import { NextRequest, NextResponse } from "next/server";
import { isAddress, zeroAddress, type Address } from "viem";
import {
  QMS_GOVERNANCE_CONTRACT_ADDRESS,
  QMS_GOVERNANCE_REWARDS_ABI,
} from "@/contracts/qmsGovernanceRewards";
import {
  QMS_MEMO_ESCROW_ABI,
  QMS_MEMO_ESCROW_CONTRACT_ADDRESS,
} from "@/contracts/qmsMemoEscrow";
import {
  QMS_STRATEGY_CONTRACT_ADDRESS,
  QMS_STRATEGY_VAULT_ABI,
} from "@/contracts/qmsStrategyVault";
import { ERC20_MINIMAL_ABI, findCanonicalToken, formatTokenUnits } from "@/config/tokens";
import {
  fetchAddressTokenTransfers,
  fetchAddressTransactions,
  fetchRecentNetworkTransactions,
} from "@/lib/explorer";
import {
  getActivePersistenceBackend,
  getSharedMemoEscrowContractAddress,
  listEncryptedMemosForAddress,
  listGovernanceActivityForAddress,
  listGroupBillsForAddress,
  listPaymentRequestsForAddress,
  listPrivateInvoicesForAddress,
  listStrategyRecordsForAddress,
  listVerifiedTransactionsForAddress,
  sanitizeEncryptedMemo,
} from "@/lib/persistence";
import { executeWithRpcFailover } from "@/lib/rpc";
import { normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

export interface OnChainActivityEventItem {
  id: string;
  category: "payments" | "strategy" | "governance";
  title: string;
  subtitle: string;
  amountLabel: string;
  status: string;
  timestamp: string | null;
  txHash: string;
}

function resolveOptionalContract(
  raw: string | null,
  fallback: Address | null
): Address | null {
  if (raw && isAddress(raw.trim())) {
    return raw.trim() as Address;
  }
  return fallback;
}

export async function GET(request: NextRequest) {
  const rawAddress = request.nextUrl.searchParams.get("address");
  const summaryOnly = request.nextUrl.searchParams.get("summary") === "1";

  let normalizedAddress: string | null = null;
  if (rawAddress) {
    try {
      normalizedAddress = normalizeAddress(rawAddress);
    } catch {
      return NextResponse.json(
        { error: "Invalid wallet address parameter." },
        { status: 400 }
      );
    }
  }

  if (summaryOnly && normalizedAddress) {
    const [invoices, strategies, governance] = await Promise.all([
      listPrivateInvoicesForAddress(normalizedAddress),
      listStrategyRecordsForAddress(normalizedAddress),
      listGovernanceActivityForAddress(normalizedAddress),
    ]);
    return NextResponse.json({
      privateInvoicesCount: invoices.length,
      strategiesCount: strategies.length,
      governanceCount: governance.length,
      backend: getActivePersistenceBackend(),
    });
  }

  const sharedMemo = await getSharedMemoEscrowContractAddress();
  const memoContract = resolveOptionalContract(
    request.nextUrl.searchParams.get("memoContract"),
    QMS_MEMO_ESCROW_CONTRACT_ADDRESS ??
      (sharedMemo && isAddress(sharedMemo) ? (sharedMemo as Address) : null)
  );
  const strategyContract = resolveOptionalContract(
    request.nextUrl.searchParams.get("strategyContract"),
    QMS_STRATEGY_CONTRACT_ADDRESS
  );
  const governanceContract = resolveOptionalContract(
    request.nextUrl.searchParams.get("governanceContract"),
    QMS_GOVERNANCE_CONTRACT_ADDRESS
  );

  const [
    verifiedTxs,
    privateInvoices,
    encryptedMemos,
    strategyRecords,
    governanceActivity,
    legacyPaymentRequests,
    legacyGroupBills,
    explorerAddressTxs,
    explorerTokenTransfers,
    recentNetworkTxs,
  ] = await Promise.all([
    normalizedAddress
      ? listVerifiedTransactionsForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listPrivateInvoicesForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listEncryptedMemosForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listStrategyRecordsForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listGovernanceActivityForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listPaymentRequestsForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listGroupBillsForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? fetchAddressTransactions(normalizedAddress, 30).catch(() => [])
      : Promise.resolve([]),
    normalizedAddress
      ? fetchAddressTokenTransfers(normalizedAddress, 30).catch(() => [])
      : Promise.resolve([]),
    fetchRecentNetworkTransactions(20).catch(() => []),
  ]);

  const onChainEvents: OnChainActivityEventItem[] = [];

  if (
    normalizedAddress &&
    (memoContract || strategyContract || governanceContract)
  ) {
    try {
      await executeWithRpcFailover(async (client) => {
        const latestBlock = await client.getBlockNumber().catch(() => 0n);
        const fromBlock = latestBlock > 50_000n ? latestBlock - 50_000n : 0n;
        const userAddr = normalizedAddress as Address;
        const userLower = normalizedAddress!.toLowerCase();

        const tokenMetaCache = new Map<
          string,
          { symbol: string; decimals: number }
        >();
        const getTokenMeta = async (tokenAddr: Address) => {
          const lower = tokenAddr.toLowerCase();
          if (lower === zeroAddress) {
            return { symbol: "QMS", decimals: 18 };
          }
          const cached = tokenMetaCache.get(lower);
          if (cached) return cached;
          const canonical = findCanonicalToken(lower);
          if (canonical) {
            const meta = {
              symbol: canonical.symbol,
              decimals: canonical.decimals,
            };
            tokenMetaCache.set(lower, meta);
            return meta;
          }
          try {
            const [sym, dec] = await Promise.all([
              client.readContract({
                address: tokenAddr,
                abi: ERC20_MINIMAL_ABI,
                functionName: "symbol",
              }),
              client.readContract({
                address: tokenAddr,
                abi: ERC20_MINIMAL_ABI,
                functionName: "decimals",
              }),
            ]);
            const meta = {
              symbol: String(sym || "ERC20"),
              decimals: Number(dec),
            };
            tokenMetaCache.set(lower, meta);
            return meta;
          } catch {
            return { symbol: "ERC20", decimals: 18 };
          }
        };

        const tasks: Array<Promise<void>> = [];

        if (memoContract) {
          tasks.push(
            (async () => {
              const code = await client
                .getCode({ address: memoContract })
                .catch(() => "0x");
              if (!code || code === "0x") return;

              const [createdLogs, claimedLogs, refundedLogs] = await Promise.all([
                client
                  .getContractEvents({
                    address: memoContract,
                    abi: QMS_MEMO_ESCROW_ABI,
                    eventName: "MemoCreated",
                    fromBlock,
                    toBlock: "latest",
                  })
                  .catch(() => []),
                client
                  .getContractEvents({
                    address: memoContract,
                    abi: QMS_MEMO_ESCROW_ABI,
                    eventName: "PaymentClaimed",
                    args: { recipient: userAddr },
                    fromBlock,
                    toBlock: "latest",
                  })
                  .catch(() => []),
                client
                  .getContractEvents({
                    address: memoContract,
                    abi: QMS_MEMO_ESCROW_ABI,
                    eventName: "PaymentRefunded",
                    args: { sender: userAddr },
                    fromBlock,
                    toBlock: "latest",
                  })
                  .catch(() => []),
              ]);

              for (const ev of createdLogs) {
                const args = ev.args;
                if (!args?.sender || !args?.recipient || !ev.transactionHash) {
                  continue;
                }
                const s = args.sender.toLowerCase();
                const r = args.recipient.toLowerCase();
                if (s !== userLower && r !== userLower) continue;
                const hasPay = Boolean(args.hasPayment);
                const meta = hasPay && args.token
                  ? await getTokenMeta(args.token)
                  : { symbol: "QMS", decimals: 18 };
                onChainEvents.push({
                  id: `oc-memo-create-${ev.transactionHash}`,
                  category: "payments",
                  title: hasPay
                    ? "Encrypted Memo + Escrow Created"
                    : "Encrypted Memo Registered",
                  subtitle: `${s === userLower ? "Sent to" : "Received from"} ${(s === userLower ? args.recipient : args.sender).slice(0, 8)}…${(s === userLower ? args.recipient : args.sender).slice(-4)}`,
                  amountLabel:
                    hasPay && args.amount
                      ? `${formatTokenUnits(args.amount, meta.decimals, 6)} ${meta.symbol}`
                      : "Encrypted Memo",
                  status: hasPay ? "locked" : "confirmed",
                  timestamp: null,
                  txHash: ev.transactionHash,
                });
              }

              for (const ev of claimedLogs) {
                const args = ev.args;
                if (!ev.transactionHash || !args?.token) continue;
                const meta = await getTokenMeta(args.token);
                onChainEvents.push({
                  id: `oc-memo-claim-${ev.transactionHash}`,
                  category: "payments",
                  title: "Escrow Payment Claimed",
                  subtitle: `Claimed by ${userAddr.slice(0, 8)}…${userAddr.slice(-4)}`,
                  amountLabel: `${formatTokenUnits(args.amount ?? 0n, meta.decimals, 6)} ${meta.symbol}`,
                  status: "claimed",
                  timestamp: args.claimedAt
                    ? new Date(Number(args.claimedAt) * 1000).toISOString()
                    : null,
                  txHash: ev.transactionHash,
                });
              }

              for (const ev of refundedLogs) {
                const args = ev.args;
                if (!ev.transactionHash || !args?.token) continue;
                const meta = await getTokenMeta(args.token);
                onChainEvents.push({
                  id: `oc-memo-refund-${ev.transactionHash}`,
                  category: "payments",
                  title: "Expired Escrow Refunded",
                  subtitle: `Refunded to ${userAddr.slice(0, 8)}…${userAddr.slice(-4)}`,
                  amountLabel: `${formatTokenUnits(args.amount ?? 0n, meta.decimals, 6)} ${meta.symbol}`,
                  status: "refunded",
                  timestamp: args.refundedAt
                    ? new Date(Number(args.refundedAt) * 1000).toISOString()
                    : null,
                  txHash: ev.transactionHash,
                });
              }
            })()
          );
        }

        if (strategyContract) {
          tasks.push(
            (async () => {
              const code = await client
                .getCode({ address: strategyContract })
                .catch(() => "0x");
              if (!code || code === "0x") return;

              const [createdLogs, withdrawnLogs] = await Promise.all([
                client
                  .getContractEvents({
                    address: strategyContract,
                    abi: QMS_STRATEGY_VAULT_ABI,
                    eventName: "StrategyCreated",
                    args: { owner: userAddr },
                    fromBlock,
                    toBlock: "latest",
                  })
                  .catch(() => []),
                client
                  .getContractEvents({
                    address: strategyContract,
                    abi: QMS_STRATEGY_VAULT_ABI,
                    eventName: "StrategyWithdrawn",
                    args: { owner: userAddr },
                    fromBlock,
                    toBlock: "latest",
                  })
                  .catch(() => []),
              ]);

              for (const ev of createdLogs) {
                const args = ev.args;
                if (!ev.transactionHash) continue;
                onChainEvents.push({
                  id: `oc-strat-create-${ev.transactionHash}`,
                  category: "strategy",
                  title: `Strategy #${args.strategyId?.toString() ?? "—"} Created`,
                  subtitle: args.unlockAt
                    ? `Unlocks ${new Date(Number(args.unlockAt) * 1000).toLocaleDateString("en-US")}`
                    : "Locked in QmsStrategyVault",
                  amountLabel: `${formatTokenUnits(args.principal ?? 0n, 18, 4)} QMS`,
                  status: "locked",
                  timestamp: null,
                  txHash: ev.transactionHash,
                });
              }

              for (const ev of withdrawnLogs) {
                const args = ev.args;
                if (!ev.transactionHash) continue;
                const total = (args.principal ?? 0n) + (args.rewardPaid ?? 0n);
                onChainEvents.push({
                  id: `oc-strat-withdraw-${ev.transactionHash}`,
                  category: "strategy",
                  title: `Strategy #${args.strategyId?.toString() ?? "—"} Withdrawn`,
                  subtitle: `Reward paid: ${formatTokenUnits(args.rewardPaid ?? 0n, 18, 4)} QMS`,
                  amountLabel: `${formatTokenUnits(total, 18, 4)} QMS`,
                  status: "withdrawn",
                  timestamp: null,
                  txHash: ev.transactionHash,
                });
              }
            })()
          );
        }

        if (governanceContract) {
          tasks.push(
            (async () => {
              const code = await client
                .getCode({ address: governanceContract })
                .catch(() => "0x");
              if (!code || code === "0x") return;

              const [voteLogs, rewardLogs, proposalLogs] = await Promise.all([
                client
                  .getContractEvents({
                    address: governanceContract,
                    abi: QMS_GOVERNANCE_REWARDS_ABI,
                    eventName: "VoteCast",
                    args: { voter: userAddr },
                    fromBlock,
                    toBlock: "latest",
                  })
                  .catch(() => []),
                client
                  .getContractEvents({
                    address: governanceContract,
                    abi: QMS_GOVERNANCE_REWARDS_ABI,
                    eventName: "RewardClaimed",
                    args: { recipient: userAddr },
                    fromBlock,
                    toBlock: "latest",
                  })
                  .catch(() => []),
                client
                  .getContractEvents({
                    address: governanceContract,
                    abi: QMS_GOVERNANCE_REWARDS_ABI,
                    eventName: "ProposalCreated",
                    args: { proposer: userAddr },
                    fromBlock,
                    toBlock: "latest",
                  })
                  .catch(() => []),
              ]);

              for (const ev of voteLogs) {
                const args = ev.args;
                if (!ev.transactionHash) continue;
                const choice =
                  args.support === 1 ? "FOR" : args.support === 0 ? "AGAINST" : "ABSTAIN";
                onChainEvents.push({
                  id: `oc-gov-vote-${ev.transactionHash}`,
                  category: "governance",
                  title: `Governance Vote (${choice}) · Proposal #${args.proposalId?.toString() ?? "—"}`,
                  subtitle: `Voting weight: ${formatTokenUnits(args.weight ?? 0n, 18, 2)} QMS`,
                  amountLabel: `${formatTokenUnits(args.weight ?? 0n, 18, 2)} QMS`,
                  status: "confirmed",
                  timestamp: null,
                  txHash: ev.transactionHash,
                });
              }

              for (const ev of rewardLogs) {
                const args = ev.args;
                if (!ev.transactionHash) continue;
                onChainEvents.push({
                  id: `oc-gov-claim-${ev.transactionHash}`,
                  category: "governance",
                  title: "Participation Reward Claimed",
                  subtitle: `Contract ${governanceContract.slice(0, 8)}…${governanceContract.slice(-4)}`,
                  amountLabel: `${formatTokenUnits(args.amount ?? 0n, 18, 4)} QMS`,
                  status: "claimed",
                  timestamp: null,
                  txHash: ev.transactionHash,
                });
              }

              for (const ev of proposalLogs) {
                const args = ev.args;
                if (!ev.transactionHash) continue;
                onChainEvents.push({
                  id: `oc-gov-prop-${ev.transactionHash}`,
                  category: "governance",
                  title: `Proposal #${args.proposalId?.toString() ?? "—"} Created`,
                  subtitle: args.title ? String(args.title) : "Governance proposal",
                  amountLabel: "Proposal",
                  status: "confirmed",
                  timestamp: args.startTime
                    ? new Date(Number(args.startTime) * 1000).toISOString()
                    : null,
                  txHash: ev.transactionHash,
                });
              }
            })()
          );
        }

        await Promise.all(tasks);
      });
    } catch {
      // Fall back gracefully to explorer + persistence records
    }
  }

  return NextResponse.json({
    verifiedTransactions: verifiedTxs,
    privateInvoices,
    encryptedMemos: encryptedMemos.map(sanitizeEncryptedMemo),
    encryptedMemosCount: encryptedMemos.length,
    strategyRecords,
    governanceActivity,
    // Read-only preservation of historical records (never shown as active creation features)
    legacyPaymentRequests,
    legacyGroupBills,
    explorerAddressTransactions: explorerAddressTxs,
    explorerTokenTransfers,
    onChainEvents,
    networkTransactions: recentNetworkTxs,
    backend: getActivePersistenceBackend(),
    fetchedAt: new Date().toISOString(),
  });
}
