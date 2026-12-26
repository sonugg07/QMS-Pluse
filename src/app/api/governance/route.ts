import { NextRequest, NextResponse } from "next/server";
import type { Address } from "viem";
import { z } from "zod";
import { QMS_TESTNET } from "@/config/network";
import { QMS_GOVERNANCE_CONTRACT_ADDRESS } from "@/contracts/qmsGovernanceRewards";
import {
  getActivePersistenceBackend,
  listGovernanceActivityForAddress,
  recordGovernanceEntry,
  recordVerifiedTransaction,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { checkContractDeployed, verifyTransactionOnChain } from "@/lib/rpc";
import { isValidTxHash, normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

const recordGovSchema = z.object({
  walletAddress: z.string().min(42).max(42),
  contractAddress: z.string().min(42).max(42).optional(),
  actionType: z.enum(["vote", "claim"]),
  proposalId: z.string().max(64).nullable().optional(),
  support: z.number().int().min(0).max(2).nullable().optional(),
  amountWei: z.string().regex(/^[0-9]+$/).optional(),
  txHash: z.string().refine(isValidTxHash, "Invalid transaction hash."),
});

export async function GET(request: NextRequest) {
  const rawAddress = request.nextUrl.searchParams.get("address");
  const rawContract = request.nextUrl.searchParams.get("contractAddress");

  let normalizedAddress: string | null = null;
  if (rawAddress) {
    try {
      normalizedAddress = normalizeAddress(rawAddress);
    } catch {
      return NextResponse.json(
        { error: "Invalid wallet address." },
        { status: 400 }
      );
    }
  }

  let targetContract: Address | null = QMS_GOVERNANCE_CONTRACT_ADDRESS;
  if (rawContract) {
    try {
      targetContract = normalizeAddress(rawContract);
    } catch {
      return NextResponse.json(
        { error: "Invalid governance contract address." },
        { status: 400 }
      );
    }
  }

  const deployed = targetContract
    ? await checkContractDeployed(targetContract)
    : false;

  const history = normalizedAddress
    ? await listGovernanceActivityForAddress(normalizedAddress)
    : [];

  return NextResponse.json({
    contractAddress: targetContract,
    contractDeployed: deployed,
    history,
    backend: getActivePersistenceBackend(),
    fetchedAt: new Date().toISOString(),
  });
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`governance:${clientIp}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  try {
    const body = await request.json();
    const parsed = recordGovSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400 }
      );
    }

    const targetContract = (
      parsed.data.contractAddress
        ? normalizeAddress(parsed.data.contractAddress)
        : QMS_GOVERNANCE_CONTRACT_ADDRESS
    ) as Address | null;

    if (!targetContract) {
      return NextResponse.json(
        { error: "Governance & Rewards contract is not deployed on QMS Testnet." },
        { status: 503 }
      );
    }

    const deployed = await checkContractDeployed(targetContract);
    if (!deployed) {
      return NextResponse.json(
        { error: "No contract bytecode found at the configured Governance contract address." },
        { status: 503 }
      );
    }

    const walletAddress = normalizeAddress(parsed.data.walletAddress);
    const onChain = await verifyTransactionOnChain(
      parsed.data.txHash as `0x${string}`
    );

    if (onChain.status !== "success" || onChain.blockNumber === null) {
      return NextResponse.json(
        { error: "Transaction is not confirmed on-chain." },
        { status: 400 }
      );
    }
    if (
      onChain.from.toLowerCase() !== walletAddress ||
      onChain.to?.toLowerCase() !== targetContract.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "Transaction does not match wallet and Governance contract." },
        { status: 400 }
      );
    }

    const record = await recordGovernanceEntry({
      walletAddress,
      contractAddress: targetContract,
      actionType: parsed.data.actionType,
      proposalId: parsed.data.proposalId ?? null,
      support: parsed.data.support ?? null,
      amountWei: parsed.data.amountWei ?? "0",
      txHash: onChain.hash,
      blockNumber: Number(onChain.blockNumber),
    });

    await recordVerifiedTransaction({
      tx_hash: onChain.hash,
      chain_id: QMS_TESTNET.chainId,
      from_address: onChain.from,
      to_address: onChain.to,
      amount_wei: parsed.data.amountWei ?? "0",
      status: "confirmed",
      block_number: Number(onChain.blockNumber),
      confirmations: onChain.confirmations,
      category:
        parsed.data.actionType === "vote" ? "governance_vote" : "reward_claim",
      reference_id: parsed.data.proposalId ?? record.id,
      note:
        parsed.data.actionType === "vote"
          ? `Governance Vote (Proposal #${parsed.data.proposalId ?? "—"})`
          : "Participation Reward Claim",
    });

    return NextResponse.json({ record }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to record governance transaction.",
      },
      { status: 500 }
    );
  }
}
