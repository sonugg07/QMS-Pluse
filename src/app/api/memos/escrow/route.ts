import { NextRequest, NextResponse } from "next/server";
import { isAddress, zeroAddress, type Address } from "viem";
import { z } from "zod";
import { QMS_TESTNET } from "@/config/network";
import { ERC20_MINIMAL_ABI, findCanonicalToken } from "@/config/tokens";
import {
  detectEscrowProtocolVersion,
  QMS_MEMO_ESCROW_ABI,
  QMS_MEMO_ESCROW_CONTRACT_ADDRESS,
  readEscrowMemoCompat,
} from "@/contracts/qmsMemoEscrow";
import {
  DuplicatePaymentError,
  getActivePersistenceBackend,
  getSharedMemoEscrowContractAddress,
  listEncryptedMemoEscrowRecords,
  recordMemoEscrowSettlement,
  recordVerifiedTransaction,
  setSharedMemoEscrowContractAddress,
} from "@/lib/persistence";
import {
  executeWithRpcFailover,
  verifyTransactionOnChain,
} from "@/lib/rpc";
import { isValidTxHash, normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

export type EscrowPublicStatus = "LOCKED" | "CLAIMED" | "EXPIRED" | "REFUNDED";

export interface PublicEscrowPaymentRecord {
  memoId: string;
  sender: string;
  recipient: string;
  tokenAddress: string;
  tokenSymbol: string;
  tokenName: string;
  decimals: number;
  amountWei: string;
  createdAt: string;
  expiresAt: string | null;
  settledAt: string | null;
  creationTxHash: string | null;
  claimTxHash: string | null;
  refundTxHash: string | null;
  status: EscrowPublicStatus;
}

const settleSchema = z.object({
  memoId: z.string().min(6).max(100),
  contractAddress: z.string().min(42).max(42),
  action: z.enum(["claim", "refund"]),
  txHash: z.string().refine(isValidTxHash, "Invalid transaction hash."),
  walletAddress: z.string().min(42).max(42),
});

const registerContractSchema = z.object({
  action: z.literal("register_contract"),
  contractAddress: z.string().min(42).max(42),
});

export async function GET(request: NextRequest) {
  const customContract = request.nextUrl.searchParams.get("contractAddress")?.trim();
  const statusFilter = request.nextUrl.searchParams.get("status")?.toUpperCase();

  let contractAddress: Address | null = QMS_MEMO_ESCROW_CONTRACT_ADDRESS;
  if (customContract && isAddress(customContract)) {
    contractAddress = customContract as Address;
  } else if (!contractAddress) {
    const shared = await getSharedMemoEscrowContractAddress();
    if (shared && isAddress(shared)) {
      contractAddress = shared as Address;
    }
  }

  let onChainRecords: PublicEscrowPaymentRecord[] = [];
  let contractDeployed = false;
  let protocolVersion: 1 | 2 | null = null;

  if (contractAddress) {
    try {
      const { data } = await executeWithRpcFailover(async (client) => {
        const bytecode = await client.getCode({ address: contractAddress! });
        if (!bytecode || bytecode === "0x") {
          return {
            deployed: false,
            protocolVersion: null as 1 | 2 | null,
            records: [] as PublicEscrowPaymentRecord[],
          };
        }

        const detectedVersion = await detectEscrowProtocolVersion(
          client,
          contractAddress!
        );

        const latestBlock = await client.getBlockNumber().catch(() => 0n);
        const fromBlock = latestBlock > 50_000n ? latestBlock - 50_000n : 0n;

        const [createdLogs, claimedLogs, refundedLogs] = await Promise.all([
          client
            .getContractEvents({
              address: contractAddress!,
              abi: QMS_MEMO_ESCROW_ABI,
              eventName: "MemoCreated",
              fromBlock,
              toBlock: "latest",
            })
            .catch(() => []),
          client
            .getContractEvents({
              address: contractAddress!,
              abi: QMS_MEMO_ESCROW_ABI,
              eventName: "PaymentClaimed",
              fromBlock,
              toBlock: "latest",
            })
            .catch(() => []),
          client
            .getContractEvents({
              address: contractAddress!,
              abi: QMS_MEMO_ESCROW_ABI,
              eventName: "PaymentRefunded",
              fromBlock,
              toBlock: "latest",
            })
            .catch(() => []),
        ]);

        const createdTxByMemo = new Map<string, string>();
        for (const ev of createdLogs) {
          if (ev.args?.memoId && ev.transactionHash) {
            createdTxByMemo.set(ev.args.memoId.toLowerCase(), ev.transactionHash.toLowerCase());
          }
        }
        const claimedTxByMemo = new Map<string, string>();
        for (const ev of claimedLogs) {
          if (ev.args?.memoId && ev.transactionHash) {
            claimedTxByMemo.set(ev.args.memoId.toLowerCase(), ev.transactionHash.toLowerCase());
          }
        }
        const refundedTxByMemo = new Map<string, string>();
        for (const ev of refundedLogs) {
          if (ev.args?.memoId && ev.transactionHash) {
            refundedTxByMemo.set(ev.args.memoId.toLowerCase(), ev.transactionHash.toLowerCase());
          }
        }

        const slice = await client.readContract({
          address: contractAddress!,
          abi: QMS_MEMO_ESCROW_ABI,
          functionName: "getMemoIdsSlice",
          args: [0n, 40n],
        });

        const memoStates = await Promise.all(
          slice.map(async (memoId) => {
            const [m, effStatus] = await Promise.all([
              readEscrowMemoCompat(
                client,
                contractAddress!,
                memoId,
                detectedVersion,
                false
              ),
              client.readContract({
                address: contractAddress!,
                abi: QMS_MEMO_ESCROW_ABI,
                functionName: "getEffectiveStatus",
                args: [memoId],
              }),
            ]);
            return { memoId, m, effStatus: Number(effStatus) };
          })
        );

        const persistedPayments = await listEncryptedMemoEscrowRecords(100);
        const persistedMap = new Map(
          persistedPayments
            .filter((p) => p.memo_id)
            .map((p) => [p.memo_id!.toLowerCase(), p])
        );

        const tokenMetaCache = new Map<
          string,
          { symbol: string; name: string; decimals: number }
        >();

        const paymentEntries = memoStates.filter(
          (entry) => entry.m.hasPayment && entry.effStatus >= 1
        );

        const records: PublicEscrowPaymentRecord[] = [];
        for (const entry of paymentEntries) {
          const { memoId, m, effStatus } = entry;
          const tokenLower = m.token.toLowerCase();
          let meta = tokenMetaCache.get(tokenLower);
          if (!meta) {
            const canonical = findCanonicalToken(tokenLower);
            if (canonical) {
              meta = {
                symbol: canonical.symbol,
                name: canonical.name,
                decimals: canonical.decimals,
              };
            } else if (tokenLower === zeroAddress) {
              meta = { symbol: "QMS", name: "QMS Native", decimals: 18 };
            } else {
              try {
                const [symbol, name, decimals] = await Promise.all([
                  client.readContract({
                    address: m.token,
                    abi: ERC20_MINIMAL_ABI,
                    functionName: "symbol",
                  }),
                  client.readContract({
                    address: m.token,
                    abi: ERC20_MINIMAL_ABI,
                    functionName: "name",
                  }),
                  client.readContract({
                    address: m.token,
                    abi: ERC20_MINIMAL_ABI,
                    functionName: "decimals",
                  }),
                ]);
                meta = {
                  symbol: String(symbol || "ERC20"),
                  name: String(name || "Verified ERC-20"),
                  decimals: Number(decimals),
                };
              } catch {
                meta = { symbol: "ERC20", name: "Token Contract", decimals: 18 };
              }
            }
            tokenMetaCache.set(tokenLower, meta);
          }

          const persisted = persistedMap.get(memoId.toLowerCase());
          const memoKey = memoId.toLowerCase();
          const mappedStatus: EscrowPublicStatus =
            effStatus === 2
              ? "CLAIMED"
              : effStatus === 3
                ? "EXPIRED"
                : effStatus === 4
                  ? "REFUNDED"
                  : "LOCKED";

          records.push({
            memoId: memoKey,
            sender: m.sender.toLowerCase(),
            recipient: m.recipient.toLowerCase(),
            tokenAddress: tokenLower,
            tokenSymbol: meta.symbol,
            tokenName: meta.name,
            decimals: meta.decimals,
            amountWei: m.amount.toString(),
            createdAt: new Date(Number(m.createdAt) * 1000).toISOString(),
            expiresAt:
              m.expiresAt > 0n
                ? new Date(Number(m.expiresAt) * 1000).toISOString()
                : null,
            settledAt:
              m.claimedAt > 0n
                ? new Date(Number(m.claimedAt) * 1000).toISOString()
                : null,
            creationTxHash:
              createdTxByMemo.get(memoKey) ?? persisted?.tx_hash ?? null,
            claimTxHash:
              claimedTxByMemo.get(memoKey) ?? persisted?.claim_tx_hash ?? null,
            refundTxHash:
              refundedTxByMemo.get(memoKey) ?? persisted?.refund_tx_hash ?? null,
            status: mappedStatus,
          });
        }

        return { deployed: true, protocolVersion: detectedVersion, records };
      });

      contractDeployed = data.deployed;
      protocolVersion = data.protocolVersion;
      onChainRecords = data.records;
    } catch {
      contractDeployed = false;
      protocolVersion = null;
      onChainRecords = [];
    }
  }

  const filtered =
    statusFilter &&
    ["LOCKED", "CLAIMED", "EXPIRED", "REFUNDED"].includes(statusFilter)
      ? onChainRecords.filter((r) => r.status === statusFilter)
      : onChainRecords;

  return NextResponse.json({
    contractAddress,
    contractDeployed,
    protocolVersion,
    records: filtered,
    backend: getActivePersistenceBackend(),
    fetchedAt: new Date().toISOString(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const registerParsed = registerContractSchema.safeParse(body);
    if (registerParsed.success) {
      const addr = normalizeAddress(registerParsed.data.contractAddress);
      const { data: hasCode } = await executeWithRpcFailover(async (client) => {
        const code = await client.getCode({ address: addr as Address });
        return Boolean(code && code !== "0x");
      });
      if (!hasCode) {
        return NextResponse.json(
          { error: "No contract bytecode found at that address on Chain 19480." },
          { status: 400 }
        );
      }
      await setSharedMemoEscrowContractAddress(addr);
      return NextResponse.json({
        contractAddress: addr,
        contractDeployed: true,
      });
    }

    const parsed = settleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid escrow settlement." },
        { status: 400 }
      );
    }

    const contractAddress = normalizeAddress(parsed.data.contractAddress);
    const walletAddress = normalizeAddress(parsed.data.walletAddress);
    const txHash = parsed.data.txHash as `0x${string}`;

    const onChainTx = await verifyTransactionOnChain(txHash);
    if (onChainTx.status !== "success") {
      return NextResponse.json(
        {
          error:
            onChainTx.status === "reverted"
              ? "Transaction reverted on-chain."
              : "Transaction is still pending confirmation.",
        },
        { status: 409 }
      );
    }
    if (onChainTx.from.toLowerCase() !== walletAddress) {
      return NextResponse.json(
        { error: "Transaction caller does not match wallet address." },
        { status: 400 }
      );
    }

    const { data: chainMemo } = await executeWithRpcFailover(async (client) => {
      const ver = await detectEscrowProtocolVersion(
        client,
        contractAddress as Address
      );
      return readEscrowMemoCompat(
        client,
        contractAddress as Address,
        parsed.data.memoId as `0x${string}`,
        ver,
        false
      );
    });

    const expectedStatus = parsed.data.action === "claim" ? 2 : 3;
    if (Number(chainMemo.paymentStatus) !== expectedStatus) {
      return NextResponse.json(
        {
          error: `On-chain escrow status is not ${parsed.data.action.toUpperCase()}ED yet.`,
        },
        { status: 409 }
      );
    }

    if (
      parsed.data.action === "claim" &&
      chainMemo.recipient.toLowerCase() !== walletAddress
    ) {
      return NextResponse.json(
        { error: "Only the authorized recipient wallet can record a claim." },
        { status: 403 }
      );
    }
    if (
      parsed.data.action === "refund" &&
      chainMemo.sender.toLowerCase() !== walletAddress
    ) {
      return NextResponse.json(
        { error: "Only the original sender wallet can record a refund." },
        { status: 403 }
      );
    }

    await setSharedMemoEscrowContractAddress(contractAddress);

    const settledAtIso =
      chainMemo.claimedAt > 0n
        ? new Date(Number(chainMemo.claimedAt) * 1000).toISOString()
        : new Date().toISOString();

    let updatedMemo = null;
    try {
      updatedMemo = await recordMemoEscrowSettlement({
        idOrMemoId: parsed.data.memoId,
        action: parsed.data.action,
        txHash,
        settledAtIso,
      });
    } catch (err) {
      if (err instanceof DuplicatePaymentError) {
        throw err;
      }
      // On serverless containers without Supabase, claim/refund may land on a container
      // without the sender's /tmp memo record; on-chain settlement is already verified above.
      const msg = err instanceof Error ? err.message : "";
      if (!msg.toLowerCase().includes("not found")) {
        throw err;
      }
    }

    await recordVerifiedTransaction({
      tx_hash: txHash,
      chain_id: QMS_TESTNET.chainId,
      from_address: walletAddress,
      to_address: contractAddress,
      amount_wei:
        chainMemo.token.toLowerCase() === zeroAddress
          ? chainMemo.amount.toString()
          : "0",
      status: "confirmed",
      block_number:
        onChainTx.blockNumber !== null ? Number(onChainTx.blockNumber) : null,
      confirmations: onChainTx.confirmations,
      category: parsed.data.action === "claim" ? "memo_claim" : "memo_refund",
      reference_id: parsed.data.memoId.toLowerCase(),
      note:
        parsed.data.action === "claim"
          ? "Claimed Encrypted Memo Escrow Payment"
          : "Refunded Expired Memo Escrow Payment",
    });

    return NextResponse.json({
      memo: updatedMemo,
      settledOnChain: true,
      txHash,
      status: parsed.data.action === "claim" ? "claimed" : "refunded",
      backend: getActivePersistenceBackend(),
    });
  } catch (err) {
    if (err instanceof DuplicatePaymentError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to verify escrow settlement.",
      },
      { status: 500 }
    );
  }
}
