"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useAccount } from "wagmi";
import { getExplorerTxUrl } from "@/config/network";
import { formatTokenUnits } from "@/config/tokens";
import { GOVERNANCE_CONTRACT_STORAGE_KEY } from "@/contracts/qmsGovernanceRewards";
import { MEMO_ESCROW_CONTRACT_STORAGE_KEY } from "@/contracts/qmsMemoEscrow";
import { STRATEGY_CONTRACT_STORAGE_KEY } from "@/contracts/qmsStrategyVault";
import { classifyExplorerTransaction } from "@/lib/activity-classifier";
import type {
  ExplorerTokenTransferItem,
  ExplorerTxItem,
} from "@/lib/explorer";
import { formatQms, formatRelativeTime } from "@/lib/format";
import type {
  GovernanceActivityRecord,
  GroupBillRecord,
  PaymentRequestRecord,
  PrivateInvoiceRecord,
  PublicEncryptedMemoRecord,
  StrategyRecord,
  VerifiedTransactionRecord,
} from "@/lib/persistence";
import type { OnChainActivityEventItem } from "@/app/api/activity/route";
import { isValidTxHash } from "@/lib/validation";
import { truncateHex } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/dashboard/empty-state";
import { useToast } from "@/components/ui/toast";
import { FeatureHelpStrip } from "@/components/help/feature-help-strip";

type ActivityFilter =
  | "all"
  | "payments"
  | "invoices"
  | "strategy"
  | "governance"
  | "network";

const FILTER_LABELS: Record<ActivityFilter, string> = {
  all: "All Activity",
  payments: "QMS Payments",
  invoices: "Private Invoices",
  strategy: "Strategy Lab",
  governance: "Governance & Rewards",
  network: "Network Events",
};

interface ActivityApiResponse {
  verifiedTransactions: VerifiedTransactionRecord[];
  privateInvoices?: PrivateInvoiceRecord[];
  encryptedMemos?: PublicEncryptedMemoRecord[];
  strategyRecords?: StrategyRecord[];
  governanceActivity?: GovernanceActivityRecord[];
  legacyPaymentRequests?: PaymentRequestRecord[];
  legacyGroupBills?: GroupBillRecord[];
  explorerAddressTransactions: ExplorerTxItem[];
  explorerTokenTransfers?: ExplorerTokenTransferItem[];
  onChainEvents?: OnChainActivityEventItem[];
  networkTransactions: ExplorerTxItem[];
  backend: "supabase" | "local-file";
  fetchedAt: string;
}

interface UnifiedActivityRow {
  id: string;
  category: Exclude<ActivityFilter, "all">;
  title: string;
  subtitle: string;
  amountLabel: string;
  status: string;
  statusVariant: "success" | "warning" | "destructive" | "cyan" | "outline";
  provenanceLabel:
    | "On-Chain Verified"
    | "Encrypted Invoice"
    | "Encrypted Memo"
    | "Legacy Record";
  timestamp: string | null;
  txHash: string | null;
  internalHref: string | null;
}

function getKnownContractsFromStorage(): {
  memo: string | null;
  strategy: string | null;
  governance: string | null;
} {
  if (typeof window === "undefined") {
    return { memo: null, strategy: null, governance: null };
  }
  return {
    memo: window.localStorage.getItem(MEMO_ESCROW_CONTRACT_STORAGE_KEY),
    strategy: window.localStorage.getItem(STRATEGY_CONTRACT_STORAGE_KEY),
    governance: window.localStorage.getItem(GOVERNANCE_CONTRACT_STORAGE_KEY),
  };
}

function ActivityPageInner() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const { address } = useAccount();
  const { pushToast } = useToast();
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const [data, setData] = useState<ActivityApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifyHashInput, setVerifyHashInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  const loadActivity = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (address) {
        params.set("address", address);
      }
      const contracts = getKnownContractsFromStorage();
      if (contracts.memo) params.set("memoContract", contracts.memo);
      if (contracts.strategy) params.set("strategyContract", contracts.strategy);
      if (contracts.governance) {
        params.set("governanceContract", contracts.governance);
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/activity${qs}`, { cache: "no-store" });
      if (res.ok) {
        setData((await res.json()) as ActivityApiResponse);
      }
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  async function handleVerifyTx(e: React.FormEvent) {
    e.preventDefault();
    setVerifyFeedback(null);
    if (!isValidTxHash(verifyHashInput)) {
      const msg = "Enter a valid 66-character 0x transaction hash.";
      setVerifyFeedback(msg);
      pushToast({ title: "Invalid hash", description: msg, variant: "error" });
      return;
    }

    setVerifying(true);
    try {
      const res = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: verifyHashInput.trim(), category: "send" }),
      });
      const json = (await res.json()) as {
        error?: string;
        onChain?: { finalityStatus?: string };
      };
      if (!res.ok) {
        throw new Error(json.error || "Verification failed.");
      }
      setVerifyHashInput("");
      const okMsg = `Transaction verified on QMS Testnet (${
        json.onChain?.finalityStatus ?? "confirmed"
      }).`;
      setVerifyFeedback(okMsg);
      pushToast({
        title: "Receipt verified",
        description: okMsg,
        variant: "success",
      });
      await loadActivity();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not verify transaction.";
      setVerifyFeedback(msg);
      pushToast({
        title: "Verification failed",
        description: msg,
        variant: "error",
      });
    } finally {
      setVerifying(false);
    }
  }

  const rows = useMemo<UnifiedActivityRow[]>(() => {
    if (!data) return [];
    const list: UnifiedActivityRow[] = [];
    const seenHashes = new Set<string>();
    const contracts = getKnownContractsFromStorage();

    // Index explorer timestamps + ERC-20 token transfer amounts by txHash for enrichment
    const explorerTsByHash = new Map<string, string>();
    for (const tx of data.explorerAddressTransactions ?? []) {
      if (tx.hash && tx.timestamp) {
        explorerTsByHash.set(tx.hash.toLowerCase(), tx.timestamp);
      }
    }
    const tokenTransferByHash = new Map<string, ExplorerTokenTransferItem>();
    for (const tt of data.explorerTokenTransfers ?? []) {
      if (tt.txHash) {
        tokenTransferByHash.set(tt.txHash.toLowerCase(), tt);
        if (tt.timestamp && !explorerTsByHash.has(tt.txHash.toLowerCase())) {
          explorerTsByHash.set(tt.txHash.toLowerCase(), tt.timestamp);
        }
      }
    }

    for (const tx of data.verifiedTransactions) {
      seenHashes.add(tx.tx_hash.toLowerCase());
      const category: Exclude<ActivityFilter, "all"> =
        tx.category === "private_invoice"
          ? "invoices"
          : tx.category === "strategy_deposit" || tx.category === "strategy_withdraw"
            ? "strategy"
            : tx.category === "governance_vote" || tx.category === "reward_claim"
              ? "governance"
              : "payments";

      const matchedToken = tokenTransferByHash.get(tx.tx_hash.toLowerCase());
      const amountLabel =
        tx.amount_wei !== "0"
          ? `${formatQms(tx.amount_wei, 4)} QMS`
          : matchedToken
            ? `${formatTokenUnits(matchedToken.amountWei, matchedToken.decimals, 6)} ${matchedToken.tokenSymbol}`
            : "0 QMS";

      list.push({
        id: `vtx-${tx.tx_hash}`,
        category,
        title: tx.note || "Verified QMS Transaction",
        subtitle: `From ${truncateHex(tx.from_address)} → ${
          tx.to_address ? truncateHex(tx.to_address) : "Contract"
        }`,
        amountLabel,
        status: tx.status,
        statusVariant:
          tx.status === "confirmed"
            ? "success"
            : tx.status === "failed"
              ? "destructive"
              : "warning",
        provenanceLabel: "On-Chain Verified",
        timestamp: tx.verified_at ?? explorerTsByHash.get(tx.tx_hash.toLowerCase()) ?? null,
        txHash: tx.tx_hash,
        internalHref: null,
      });
    }

    for (const memo of data.encryptedMemos ?? []) {
      const txKey = memo.tx_hash?.toLowerCase();
      if (txKey && seenHashes.has(txKey)) continue;
      if (txKey) seenHashes.add(txKey);

      const amountLabel =
        memo.has_payment && memo.payment_amount_wei
          ? `${formatTokenUnits(
              memo.payment_amount_wei,
              memo.payment_decimals ?? 18,
              6
            )} ${memo.payment_symbol ?? "TOKEN"}`
          : "Encrypted Memo";

      list.push({
        id: `memo-${memo.id}`,
        category: "payments",
        title: memo.has_payment
          ? "Encrypted Memo + Escrow Payment"
          : "Encrypted Payment Memo",
        subtitle: `${truncateHex(memo.sender_address)} → ${truncateHex(memo.recipient_address)} · Code ${(memo.code_status ?? "unused").toUpperCase()}`,
        amountLabel,
        status: memo.has_payment ? memo.payment_status ?? "locked" : memo.code_status ?? "unused",
        statusVariant:
          memo.payment_status === "claimed" || memo.code_status === "used"
            ? "success"
            : "cyan",
        provenanceLabel: memo.tx_hash ? "On-Chain Verified" : "Encrypted Memo",
        timestamp: memo.payment_settled_at ?? memo.redeemed_at ?? memo.created_at,
        txHash: memo.claim_tx_hash ?? memo.tx_hash,
        internalHref: "/pay?tab=memo",
      });
    }

    for (const inv of data.privateInvoices ?? []) {
      list.push({
        id: `inv-${inv.id}`,
        category: "invoices",
        title: inv.public_summary || "Encrypted Private Invoice",
        subtitle: `Recipient ${truncateHex(inv.recipient_address)}${
          inv.payer_address ? ` · Payer ${truncateHex(inv.payer_address)}` : ""
        }`,
        amountLabel: `${formatQms(inv.amount_wei, 4)} QMS`,
        status: inv.status,
        statusVariant: inv.status === "paid" ? "success" : "warning",
        provenanceLabel: inv.tx_hash ? "On-Chain Verified" : "Encrypted Invoice",
        timestamp: inv.settled_at ?? inv.created_at,
        txHash: inv.tx_hash,
        internalHref: `/pay?tab=invoices&invoice=${inv.id}`,
      });
    }

    for (const strat of data.strategyRecords ?? []) {
      const stratHash = (strat.withdraw_tx_hash ?? strat.deposit_tx_hash).toLowerCase();
      if (!seenHashes.has(stratHash)) {
        seenHashes.add(stratHash);
        list.push({
          id: `strat-${strat.id}`,
          category: "strategy",
          title: strat.terms_summary,
          subtitle: `Unlocks ${new Date(strat.unlock_at).toLocaleDateString("en-US")}`,
          amountLabel: `${formatQms(strat.amount_wei, 4)} QMS`,
          status: strat.status,
          statusVariant: strat.status === "withdrawn" ? "success" : "cyan",
          provenanceLabel: "On-Chain Verified",
          timestamp: strat.withdrawn_at ?? strat.started_at,
          txHash: strat.withdraw_tx_hash ?? strat.deposit_tx_hash,
          internalHref: "/strategy",
        });
      }
    }

    for (const gov of data.governanceActivity ?? []) {
      if (!seenHashes.has(gov.tx_hash.toLowerCase())) {
        seenHashes.add(gov.tx_hash.toLowerCase());
        list.push({
          id: `gov-${gov.id}`,
          category: "governance",
          title:
            gov.action_type === "vote"
              ? `Governance Vote · Proposal #${gov.proposal_id ?? "—"}`
              : "Participation Reward Claim",
          subtitle: `Contract ${truncateHex(gov.contract_address)}`,
          amountLabel:
            gov.amount_wei !== "0"
              ? `${formatQms(gov.amount_wei, 4)} QMS`
              : "Vote",
          status: "confirmed",
          statusVariant: "success",
          provenanceLabel: "On-Chain Verified",
          timestamp: gov.created_at,
          txHash: gov.tx_hash,
          internalHref: "/governance",
        });
      }
    }

    // Live on-chain contract events (works even without local/Supabase persistence)
    for (const ev of data.onChainEvents ?? []) {
      const hashLower = ev.txHash.toLowerCase();
      if (seenHashes.has(hashLower)) continue;
      seenHashes.add(hashLower);
      list.push({
        id: ev.id,
        category: ev.category,
        title: ev.title,
        subtitle: ev.subtitle,
        amountLabel: ev.amountLabel,
        status: ev.status,
        statusVariant:
          ev.status === "claimed" || ev.status === "withdrawn" || ev.status === "confirmed"
            ? "success"
            : "cyan",
        provenanceLabel: "On-Chain Verified",
        timestamp: ev.timestamp ?? explorerTsByHash.get(hashLower) ?? null,
        txHash: ev.txHash,
        internalHref:
          ev.category === "governance"
            ? "/governance"
            : ev.category === "strategy"
              ? "/strategy"
              : "/pay?tab=memo",
      });
    }

    // Live explorer transactions for the connected wallet — classified accurately into Payments / Strategy / Governance
    for (const tx of data.explorerAddressTransactions ?? []) {
      if (!tx.hash || seenHashes.has(tx.hash.toLowerCase())) continue;
      seenHashes.add(tx.hash.toLowerCase());

      const classified = classifyExplorerTransaction(tx, contracts);
      const matchedToken = tokenTransferByHash.get(tx.hash.toLowerCase());
      const amountLabel =
        tx.valueWei !== "0"
          ? `${formatQms(tx.valueWei, 4)} QMS`
          : matchedToken
            ? `${formatTokenUnits(matchedToken.amountWei, matchedToken.decimals, 6)} ${matchedToken.tokenSymbol}`
            : classified.category === "governance"
              ? "Governance"
              : "0 QMS";

      list.push({
        id: `addr-${tx.hash}`,
        category: classified.category,
        title: classified.title,
        subtitle: `From ${truncateHex(tx.from)} → ${
          tx.to ? (tx.toName ? `${tx.toName} (${truncateHex(tx.to)})` : truncateHex(tx.to)) : "Contract Deployment"
        }`,
        amountLabel,
        status: tx.finality ?? tx.status ?? "confirmed",
        statusVariant: tx.status === "error" ? "destructive" : "success",
        provenanceLabel: "On-Chain Verified",
        timestamp: tx.timestamp,
        txHash: tx.hash,
        internalHref:
          classified.category === "governance"
            ? "/governance"
            : classified.category === "strategy"
              ? "/strategy"
              : null,
      });
    }

    // Remaining ERC-20 token transfers not already covered by txHash
    for (const tt of data.explorerTokenTransfers ?? []) {
      const hashLower = tt.txHash.toLowerCase();
      if (seenHashes.has(hashLower)) continue;
      seenHashes.add(hashLower);
      list.push({
        id: `tt-${tt.txHash}-${tt.tokenAddress}`,
        category: "payments",
        title: `${tt.tokenSymbol} Token Transfer${tt.method ? ` (${tt.method})` : ""}`,
        subtitle: `From ${truncateHex(tt.from)} → ${truncateHex(tt.to)}`,
        amountLabel: `${formatTokenUnits(tt.amountWei, tt.decimals, 6)} ${tt.tokenSymbol}`,
        status: "confirmed",
        statusVariant: "success",
        provenanceLabel: "On-Chain Verified",
        timestamp: tt.timestamp,
        txHash: tt.txHash,
        internalHref: null,
      });
    }

    // Preserve historical legacy records safely under All Activity (read-only)
    for (const req of data.legacyPaymentRequests ?? []) {
      list.push({
        id: `legacy-req-${req.id}`,
        category: "payments",
        title: req.description || "Historical Payment Record",
        subtitle: `Recipient ${truncateHex(req.recipient_address)}`,
        amountLabel: `${formatQms(req.amount_wei, 4)} QMS`,
        status: req.status,
        statusVariant: req.status === "paid" ? "success" : "outline",
        provenanceLabel: "Legacy Record",
        timestamp: req.settled_at ?? req.created_at,
        txHash: req.tx_hash,
        internalHref: null,
      });
    }

    for (const bill of data.legacyGroupBills ?? []) {
      list.push({
        id: `legacy-bill-${bill.id}`,
        category: "payments",
        title: bill.title,
        subtitle: `Historical bill (${bill.participants.length} participants)`,
        amountLabel: `${formatQms(bill.total_amount_wei, 4)} QMS`,
        status: bill.status,
        statusVariant: bill.status === "settled" ? "success" : "outline",
        provenanceLabel: "Legacy Record",
        timestamp: bill.created_at,
        txHash: bill.creation_tx_hash,
        internalHref: null,
      });
    }

    for (const netTx of data.networkTransactions ?? []) {
      list.push({
        id: `net-${netTx.hash}`,
        category: "network",
        title: netTx.method
          ? `Network Event (${netTx.method})`
          : "Network Transaction",
        subtitle: `Block #${netTx.blockNumber ?? "—"} · ${truncateHex(netTx.from)} → ${
          netTx.to ? truncateHex(netTx.to) : "Contract"
        }`,
        amountLabel: `${formatQms(netTx.valueWei, 4)} QMS`,
        status: netTx.finality ?? netTx.status ?? "validated",
        statusVariant: netTx.status === "error" ? "destructive" : "outline",
        provenanceLabel: "On-Chain Verified",
        timestamp: netTx.timestamp,
        txHash: netTx.hash,
        internalHref: null,
      });
    }

    list.sort((a, b) => {
      const ta = a.timestamp ? Date.parse(a.timestamp) : 0;
      const tb = b.timestamp ? Date.parse(b.timestamp) : 0;
      return tb - ta;
    });

    return list;
  }, [data]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ActivityFilter, number> = {
      all: rows.length,
      payments: 0,
      invoices: 0,
      strategy: 0,
      governance: 0,
      network: 0,
    };
    for (const r of rows) {
      counts[r.category] += 1;
    }
    return counts;
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== "all" && row.category !== filter) return false;
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.subtitle.toLowerCase().includes(q) ||
        (row.txHash?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [rows, filter, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5FC]">
            Activity Center
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Unified history of QMS payments, private invoices, strategy locks,
            governance actions, and network events.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data?.backend ? (
            <Badge variant="secondary" className="font-mono text-[11px]">
              App Store: {data.backend === "supabase" ? "Supabase" : "Local Dev"}
            </Badge>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadActivity()}
            disabled={loading}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Verify Transaction Receipt</CardTitle>
          <CardDescription>
            Check any QMS Testnet transaction hash against the live RPC, inspect
            finality status, and persist its verified receipt.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleVerifyTx}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Input
              value={verifyHashInput}
              onChange={(e) => setVerifyHashInput(e.target.value)}
              placeholder="0x transaction hash..."
              aria-label="Transaction hash to verify"
              className="flex-1 font-mono text-xs"
            />
            <Button type="submit" size="sm" disabled={verifying}>
              {verifying ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Verifying…</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Verify On-Chain</span>
                </>
              )}
            </Button>
          </form>
          {verifyFeedback ? (
            <p className="mt-2 text-xs text-[#0D58F2] dark:text-[#67E8F9]">{verifyFeedback}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Activity Ledger</CardTitle>
              <CardDescription>
                {address
                  ? `Showing records for ${truncateHex(address)} and recent QMS Testnet events.`
                  : "Showing recent QMS Testnet events. Connect your wallet to include personal records."}
              </CardDescription>
            </div>

            <div className="relative w-full md:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search hash, address, or note…"
                aria-label="Search activity"
                className="pl-9 font-mono text-xs"
              />
            </div>
          </div>

          <Tabs
            value={filter}
            onValueChange={(value) => setFilter(value as ActivityFilter)}
          >
            <TabsList className="flex h-auto flex-wrap gap-1">
              {(Object.keys(FILTER_LABELS) as ActivityFilter[]).map((key) => (
                <TabsTrigger key={key} value={key} className="gap-1.5">
                  <span>{FILTER_LABELS[key]}</span>
                  <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-[#1E2E52] dark:text-slate-300">
                    {categoryCounts[key]}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </CardHeader>

        <CardContent>
          {loading && filteredRows.length === 0 ? (
            <div className="space-y-2.5">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : filteredRows.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" aria-hidden="true" />}
              title={`No ${FILTER_LABELS[filter].toLowerCase()} recorded`}
              description={
                query.trim()
                  ? `No records matching "${query.trim()}".`
                  : "Connect your wallet to track QMS payments, private invoices, strategy locks, and governance actions."
              }
            />
          ) : (
            <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-[#F8FAFF] dark:divide-[#24345C] dark:border-[#283963] dark:bg-[#10182C]">
              {filteredRows.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-white dark:hover:bg-[#15203E] sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5FC]">
                        {row.title}
                      </span>
                      <Badge variant={row.statusVariant} className="text-[10px]">
                        {row.status}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {row.provenanceLabel}
                      </Badge>
                    </div>
                    <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                      {row.subtitle} · {formatRelativeTime(row.timestamp)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                      {row.amountLabel}
                    </span>

                    {row.internalHref ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href={row.internalHref}>Open</Link>
                      </Button>
                    ) : null}

                    {row.txHash ? (
                      <a
                        href={getExplorerTxUrl(row.txHash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                      >
                        <span>{truncateHex(row.txHash, 6, 4)}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <FeatureHelpStrip featureIds={["activity"]} />
    </div>
  );
}

export default function ActivityPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading Activity Center…
        </div>
      }
    >
      <ActivityPageInner />
    </Suspense>
  );
}
