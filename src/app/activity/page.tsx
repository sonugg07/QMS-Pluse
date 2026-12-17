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
import type { ExplorerTxItem } from "@/lib/explorer";
import { formatQms, formatRelativeTime } from "@/lib/format";
import type {
  GroupBillRecord,
  PaymentRequestRecord,
  VerifiedTransactionRecord,
} from "@/lib/persistence";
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

type ActivityFilter = "all" | "payments" | "requests" | "splits" | "network";

const FILTER_LABELS: Record<ActivityFilter, string> = {
  all: "All Activity",
  payments: "Personal Payments",
  requests: "Payment Requests",
  splits: "Group Splits",
  network: "Network Events",
};

interface ActivityApiResponse {
  verifiedTransactions: VerifiedTransactionRecord[];
  paymentRequests: PaymentRequestRecord[];
  groupBills: GroupBillRecord[];
  explorerAddressTransactions: ExplorerTxItem[];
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
  provenanceLabel: "On-Chain Verified" | "App Record";
  timestamp: string | null;
  txHash: string | null;
  internalHref: string | null;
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
      const qs = address ? `?address=${encodeURIComponent(address)}` : "";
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
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Verification failed.");
      }
      setVerifyHashInput("");
      const okMsg = "Transaction verified on QMS Testnet and recorded.";
      setVerifyFeedback(okMsg);
      pushToast({ title: "Receipt verified", description: okMsg, variant: "success" });
      await loadActivity();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not verify transaction.";
      setVerifyFeedback(msg);
      pushToast({ title: "Verification failed", description: msg, variant: "error" });
    } finally {
      setVerifying(false);
    }
  }

  const rows = useMemo<UnifiedActivityRow[]>(() => {
    if (!data) return [];
    const list: UnifiedActivityRow[] = [];
    const seenHashes = new Set<string>();

    for (const tx of data.verifiedTransactions) {
      seenHashes.add(tx.tx_hash.toLowerCase());
      list.push({
        id: `vtx-${tx.tx_hash}`,
        category:
          tx.category === "payment_request"
            ? "requests"
            : tx.category === "group_split"
              ? "splits"
              : "payments",
        title: tx.note || "Verified QMS Transfer",
        subtitle: `From ${truncateHex(tx.from_address)} → ${
          tx.to_address ? truncateHex(tx.to_address) : "Contract"
        }`,
        amountLabel: `${formatQms(tx.amount_wei, 4)} QMS`,
        status: tx.status,
        statusVariant:
          tx.status === "confirmed"
            ? "success"
            : tx.status === "failed"
              ? "destructive"
              : "warning",
        provenanceLabel: "On-Chain Verified",
        timestamp: tx.verified_at,
        txHash: tx.tx_hash,
        internalHref: null,
      });
    }

    for (const tx of data.explorerAddressTransactions) {
      if (!tx.hash || seenHashes.has(tx.hash.toLowerCase())) continue;
      seenHashes.add(tx.hash.toLowerCase());
      list.push({
        id: `addr-${tx.hash}`,
        category: "payments",
        title: tx.method ? `Wallet Tx (${tx.method})` : "On-Chain Wallet Transfer",
        subtitle: `From ${truncateHex(tx.from)} → ${
          tx.to ? truncateHex(tx.to) : "Contract Creation"
        }`,
        amountLabel: `${formatQms(tx.valueWei, 4)} QMS`,
        status: tx.status ?? "confirmed",
        statusVariant: tx.status === "error" ? "destructive" : "success",
        provenanceLabel: "On-Chain Verified",
        timestamp: tx.timestamp,
        txHash: tx.hash,
        internalHref: null,
      });
    }

    for (const req of data.paymentRequests) {
      list.push({
        id: `req-${req.id}`,
        category: "requests",
        title: req.description || "Payment Request",
        subtitle: `Recipient ${truncateHex(req.recipient_address)} · Received ${formatQms(req.received_wei, 4)} QMS`,
        amountLabel: `${formatQms(req.amount_wei, 4)} QMS`,
        status: req.status,
        statusVariant:
          req.status === "paid"
            ? "success"
            : req.status === "partial"
              ? "warning"
              : "cyan",
        provenanceLabel: req.tx_hash ? "On-Chain Verified" : "App Record",
        timestamp: req.settled_at ?? req.created_at,
        txHash: req.tx_hash,
        internalHref: `/pay?tab=links&request=${req.id}`,
      });
    }

    for (const bill of data.groupBills) {
      list.push({
        id: `split-${bill.id}`,
        category: "splits",
        title: bill.title,
        subtitle: `${bill.participants.filter((p) => p.status === "paid").length}/${bill.participants.length} participants paid`,
        amountLabel: `${formatQms(bill.total_amount_wei, 4)} QMS`,
        status: bill.status,
        statusVariant:
          bill.status === "settled"
            ? "success"
            : bill.status === "partial"
              ? "warning"
              : "cyan",
        provenanceLabel: bill.creation_tx_hash
          ? "On-Chain Verified"
          : "App Record",
        timestamp: bill.created_at,
        txHash: bill.creation_tx_hash,
        internalHref: `/pay?tab=split&split=${bill.id}`,
      });
    }

    for (const netTx of data.networkTransactions) {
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

    return list;
  }, [data]);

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
          <h2 className="text-lg font-semibold tracking-tight text-[#F1F5FC]">
            Activity Center
          </h2>
          <p className="text-sm text-[#94A3B8]">
            Unified ledger of personal QMS transfers, payment requests, Group
            Splits, and recent network events.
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
            Check any QMS Testnet transaction hash against the live RPC and
            persist its verified receipt.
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
            <p className="mt-2 text-xs text-[#36C5D9]">{verifyFeedback}</p>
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
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]"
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
                <TabsTrigger key={key} value={key}>
                  {FILTER_LABELS[key]}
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
                  : "Connect your wallet and send QMS, create a payment request, or join a Group Split to track activity here."
              }
            />
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#090E1B]/55">
              {filteredRows.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-[#151F35]/50 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[#F1F5FC]">
                        {row.title}
                      </span>
                      <Badge variant={row.statusVariant} className="text-[10px]">
                        {row.status}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {row.provenanceLabel}
                      </Badge>
                    </div>
                    <p className="truncate font-mono text-xs text-[#94A3B8]">
                      {row.subtitle} · {formatRelativeTime(row.timestamp)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-[#F1F5FC]">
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
                        className="inline-flex items-center gap-1 font-mono text-xs text-[#36C5D9] hover:underline"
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
    </div>
  );
}

export default function ActivityPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-white/[0.08] bg-[#151F35]/60 p-6 text-sm text-[#94A3B8]">
          Loading Activity Center…
        </div>
      }
    >
      <ActivityPageInner />
    </Suspense>
  );
}
