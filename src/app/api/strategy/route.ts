import { NextRequest, NextResponse } from "next/server";
import type { Address } from "viem";
import { z } from "zod";
import { QMS_TESTNET } from "@/config/network";
import { QMS_STRATEGY_CONTRACT_ADDRESS } from "@/contracts/qmsStrategyVault";
import {
  getActivePersistenceBackend,
  listStrategyRecordsForAddress,
  recordStrategyEntry,
  recordVerifiedTransaction,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { checkContractDeployed, verifyTransactionOnChain } from "@/lib/rpc";
import { isValidTxHash, normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

const recordStrategySchema = z.object({
  walletAddress: z.string().min(42).max(42),
  contractAddress: z.string().min(42).max(42).optional(),
  strategyId: z.string().max(64).nullable().optional(),
  lockDurationSeconds: z.number().int().positive(),
  termsSummary: z.string().min(3).max(240),
  depositTxHash: z.string().refine(isValidTxHash, "Invalid deposit tx hash."),
  rewardWei: z.string().regex(/^[0-9]+$/).optional(),
  unlockAtIso: z.string(),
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

  let targetContract: Address | null = QMS_STRATEGY_CONTRACT_ADDRESS;
  if (rawContract) {
    try {
      targetContract = normalizeAddress(rawContract);
    } catch {
      return NextResponse.json(
        { error: "Invalid strategy contract address." },
        { status: 400 }
      );
    }
  }

  const deployed = targetContract
    ? await checkContractDeployed(targetContract)
    : false;

  const records = normalizedAddress
    ? await listStrategyRecordsForAddress(normalizedAddress)
    : [];

  return NextResponse.json({
    contractAddress: targetContract,
    contractDeployed: deployed,
    records,
    backend: getActivePersistenceBackend(),
    fetchedAt: new Date().toISOString(),
  });
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`strategy:${clientIp}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = recordStrategySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid strategy payload." },
        { status: 400 }
      );
    }

    const targetContract = (
      parsed.data.contractAddress
        ? normalizeAddress(parsed.data.contractAddress)
        : QMS_STRATEGY_CONTRACT_ADDRESS
    ) as Address | null;

    if (!targetContract) {
      return NextResponse.json(
        { error: "Strategy Vault contract is not configured/deployed on QMS Testnet." },
        { status: 503 }
      );
    }

    const deployed = await checkContractDeployed(targetContract);
    if (!deployed) {
      return NextResponse.json(
        { error: "No contract bytecode found at the configured Strategy Vault address." },
        { status: 503 }
      );
    }

    const walletAddress = normalizeAddress(parsed.data.walletAddress);
    const onChain = await verifyTransactionOnChain(
      parsed.data.depositTxHash as `0x${string}`
    );

    if (onChain.status !== "success" || onChain.blockNumber === null) {
      return NextResponse.json(
        { error: "Strategy deposit transaction is not confirmed on-chain." },
        { status: 400 }
      );
    }
    if (
      onChain.from.toLowerCase() !== walletAddress ||
      onChain.to?.toLowerCase() !== targetContract.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "Transaction does not match wallet and deployed Strategy contract." },
        { status: 400 }
      );
    }

    const record = await recordStrategyEntry({
      walletAddress,
      contractAddress: targetContract,
      strategyId: parsed.data.strategyId ?? null,
      amountWei: onChain.valueWei.toString(),
      lockDurationSeconds: parsed.data.lockDurationSeconds,
      termsSummary: parsed.data.termsSummary,
      depositTxHash: onChain.hash,
      rewardWei: parsed.data.rewardWei ?? "0",
      unlockAtIso: parsed.data.unlockAtIso,
    });

    await recordVerifiedTransaction({
      tx_hash: onChain.hash,
      chain_id: QMS_TESTNET.chainId,
      from_address: onChain.from,
      to_address: onChain.to,
      amount_wei: onChain.valueWei.toString(),
      status: "confirmed",
      block_number: Number(onChain.blockNumber),
      confirmations: onChain.confirmations,
      category: "strategy_deposit",
      reference_id: record.id,
      note: parsed.data.termsSummary,
    });

    return NextResponse.json({ record }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to record strategy lock.",
      },
      { status: 500 }
    );
  }
}
