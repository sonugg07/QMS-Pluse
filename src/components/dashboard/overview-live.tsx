"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Blocks,
  CheckCircle2,
  Droplets,
  ExternalLink,
  FileText,
  FlaskConical,
  Lock,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Vote,
} from "lucide-react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAccount, useBalance } from "wagmi";
import { getExplorerBlockUrl, QMS_TESTNET } from "@/config/network";
import type {
  DailyTxPoint,
  ExplorerBlockItem,
  ExplorerStats,
} from "@/lib/explorer";
import {
  formatDurationMs,
  formatGweiValue,
  formatQms,
  formatRelativeTime,
} from "@/lib/format";
import { cn, truncateHex } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { QmsTokenLogo } from "@/components/ui/qms-logo";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { WalletControls } from "@/components/wallet/wallet-controls";
import { FeatureHelpStrip } from "@/components/help/feature-help-strip";

type ActivityChartMode = "daily" | "blocks";

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #DCE3F0",
  borderRadius: "10px",
  color: "#0F172A",
  fontSize: "12px",
  boxShadow: "0 10px 25px -10px rgba(13, 88, 242, 0.18)",
};

export function OverviewLiveMetrics() {
  const router = useRouter();
  const { address, chainId, isConnected } = useAccount();
  const { data: balance } = useBalance({
    address,
    chainId: QMS_TESTNET.chainId,
    query: {
      enabled: Boolean(address && chainId === QMS_TESTNET.chainId),
      refetchInterval: 15_000,
    },
  });

  const { rpcStatus, transportMode, head, lastUpdatedAt, refreshHead } =
    useQmsPulse();
  const { pushToast } = useToast();

  const [stats, setStats] = useState<ExplorerStats | null>(null);
  const [recentBlocks, setRecentBlocks] = useState<ExplorerBlockItem[]>([]);
  const [dailyTxs, setDailyTxs] = useState<DailyTxPoint[]>([]);
  const [chartMode, setChartMode] = useState<ActivityChartMode>("daily");
  const [loadingIntel, setLoadingIntel] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [quickAmount, setQuickAmount] = useState("1");
  const [quickRecipient, setQuickRecipient] = useState("");

  const loadSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/network/intelligence", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        explorerStats?: ExplorerStats | null;
        blocks?: ExplorerBlockItem[];
        dailyTransactions?: DailyTxPoint[];
      };
      setStats(json.explorerStats ?? null);
      setRecentBlocks((json.blocks ?? []).slice(0, 10));
      setDailyTxs(json.dailyTransactions ?? []);
    } catch {
      // Leave unavailable if API unreachable
    } finally {
      setLoadingIntel(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
    const timer = setInterval(() => void loadSummary(), 25_000);
    return () => clearInterval(timer);
  }, [loadSummary]);

  async function handleManualRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([refreshHead(), loadSummary()]);
      pushToast({
        title: "Workspace synced",
        description: "Updated live QMS Testnet telemetry.",
        variant: "success",
      });
    } finally {
      setRefreshing(false);
    }
  }

  function handleQuickPaySubmit(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams({ tab: "send" });
    if (quickRecipient.trim()) params.set("to", quickRecipient.trim());
    if (quickAmount.trim()) params.set("amount", quickAmount.trim());
    router.push(`/pay?${params.toString()}`);
  }

  const networkLabel =
    transportMode === "websocket"
      ? "WSS Live"
      : transportMode === "polling"
        ? "HTTPS Sync"
        : transportMode === "backup"
          ? "Backup RPC"
          : "Offline";

  const onCorrectChain = isConnected && chainId === QMS_TESTNET.chainId;
  const walletBalanceDisplay = onCorrectChain
    ? balance
      ? formatQms(balance.value, 4)
      : "Loading…"
    : "—";

  const latestHeightNum = head
    ? Number(head.latestBlockNumber)
    : recentBlocks[0]
      ? recentBlocks[0].height
      : null;

  const finalizedNum =
    head?.finalizedBlockNumber !== null &&
    head?.finalizedBlockNumber !== undefined
      ? Number(head.finalizedBlockNumber)
      : stats?.finalizedBlockNumber ?? null;

  const finalityLag =
    latestHeightNum !== null && finalizedNum !== null
      ? Math.max(0, latestHeightNum - finalizedNum)
      : null;

  const latestBlockTs =
    head?.latestBlockTimestamp ?? recentBlocks[0]?.timestamp ?? null;

  const gasPriceLabel = head?.gasPriceWei
    ? formatGweiValue(head.gasPriceWei)
    : stats?.gasPricesGwei?.average !== null &&
        stats?.gasPricesGwei?.average !== undefined
      ? `${stats.gasPricesGwei.average} Gwei`
      : "—";

  const blockWaveSeries = [...recentBlocks]
    .slice(0, 10)
    .reverse()
    .map((b) => ({
      label: `#${b.height.toLocaleString("en-US")}`,
      primary: b.transactionsCount,
      secondary:
        b.gasUsedPct !== null ? Math.round(b.gasUsedPct * 10) / 10 : 0,
    }));

  const dailyWaveSeries = dailyTxs.slice(-14).map((d) => ({
    label: d.date.slice(5),
    primary: d.transactionsCount,
  }));

  const activeSeries =
    chartMode === "daily" && dailyWaveSeries.length > 0
      ? dailyWaveSeries
      : blockWaveSeries;

  return (
    <div className="space-y-5">
      {/* Overview Header Row */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#0D58F2]">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                rpcStatus === "connected"
                  ? "bg-emerald-500"
                  : rpcStatus === "degraded"
                    ? "bg-amber-500"
                    : "bg-[#0D58F2]"
              )}
            />
            <span>Welcome to QMS Pulse</span>
          </div>
          <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Overview
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-2 rounded-full border border-[#BFD8FF] bg-[#EDF4FF] px-3 py-1.5 shadow-xs dark:border-[#2A3B68] dark:bg-[#16213E]">
            <QmsTokenLogo className="h-4 w-4 rounded" />
            <span className="text-slate-600 dark:text-slate-300">Real QMS Testnet Balance</span>
            <span className="font-mono font-semibold tabular-nums text-[#0F172A] dark:text-[#F1F5FC]">
              {walletBalanceDisplay} QMS
            </span>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-[#BFD8FF] bg-[#EDF4FF] px-3 py-1.5 shadow-xs dark:border-[#2A3B68] dark:bg-[#16213E] sm:flex">
            <span className="text-slate-600 dark:text-slate-300">Gas</span>
            <span className="font-mono font-semibold text-[#0D58F2] dark:text-[#67E8F9]">
              {gasPriceLabel}
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void handleManualRefresh()}
            disabled={refreshing}
            aria-label="Refresh workspace telemetry"
            className="h-8 w-8 rounded-full border-slate-200 bg-white"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      {/* =====================================================================
          ROW 1: ON-CHAIN THROUGHPUT + QUICK SEND QMS
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="flex flex-col justify-between p-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">
                On-Chain Throughput
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono text-3xl font-bold tracking-tight tabular-nums text-[#0F172A] sm:text-4xl">
                  {stats?.totalTransactions !== null &&
                  stats?.totalTransactions !== undefined
                    ? stats.totalTransactions.toLocaleString("en-US")
                    : recentBlocks.length > 0
                      ? `${recentBlocks.reduce((acc, b) => acc + b.transactionsCount, 0)} txs`
                      : "Syncing…"}
                </span>
                <Badge variant="cyan" className="font-mono text-[11px]">
                  {stats?.transactionsToday !== null &&
                  stats?.transactionsToday !== undefined
                    ? `${stats.transactionsToday.toLocaleString("en-US")} today`
                    : networkLabel}
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100/90 p-1 text-[11px]">
              <button
                type="button"
                onClick={() => setChartMode("daily")}
                className={cn(
                  "rounded-full px-3 py-1 font-medium transition-colors",
                  chartMode === "daily"
                    ? "bg-[#0D58F2] text-white shadow-xs"
                    : "text-slate-600 hover:text-[#0F172A]"
                )}
              >
                Daily Txs
              </button>
              <button
                type="button"
                onClick={() => setChartMode("blocks")}
                className={cn(
                  "rounded-full px-3 py-1 font-medium transition-colors",
                  chartMode === "blocks"
                    ? "bg-[#0D58F2] text-white shadow-xs"
                    : "text-slate-600 hover:text-[#0F172A]"
                )}
              >
                Recent Blocks
              </button>
            </div>
          </div>

          <div className="mt-4 h-[195px] w-full min-w-0 rounded-2xl border border-[#D4E4FF] bg-gradient-to-b from-[#EDF4FF]/80 via-[#F6FAFF]/80 to-white/95 p-2 dark:border-[#24345C] dark:bg-none dark:bg-[#10182C]">
            {loadingIntel && activeSeries.length === 0 ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : activeSeries.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFF] text-xs text-slate-500">
                Explorer chart telemetry temporarily unavailable.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={activeSeries}
                  margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="qmsWavePrimary"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#0D58F2" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#6D5DF6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tickFormatter={(val: number) =>
                      val >= 1000 ? `${Math.round(val / 1000)}k` : String(val)
                    }
                  />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="primary"
                    name="Transactions"
                    stroke="#0D58F2"
                    strokeWidth={2.4}
                    fill="url(#qmsWavePrimary)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-[11px] text-slate-500">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  onCorrectChain
                    ? "bg-emerald-500"
                    : isConnected
                      ? "bg-amber-500"
                      : "bg-[#0D58F2]"
                )}
              />
              <span>
                {!isConnected
                  ? "Wallet Disconnected"
                  : !onCorrectChain
                    ? `Wrong Network (Switch to ${QMS_TESTNET.chainId})`
                    : `Connected · ${truncateHex(address ?? "")}`}
              </span>
            </div>
            <span className="font-mono text-slate-700">
              {latestBlockTs
                ? `Last block ${formatRelativeTime(latestBlockTs)}`
                : "Syncing head…"}
            </span>
          </div>
        </Card>

        {/* Quick Pay Card */}
        <Card className="qms-gradient-border flex flex-col justify-between border-[#BFD7FF] bg-[linear-gradient(155deg,#EAF2FF_0%,#F4F8FF_52%,#EEF0FF_100%)] p-5 dark:border-[#2B3D6B] dark:bg-none dark:bg-[#141E36] lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                Quick Send QMS
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Direct transfer or encrypted invoice flow
              </p>
            </div>
            <Link
              href="/pay?tab=invoices"
              className="inline-flex items-center gap-1 rounded-full border border-[#BFD7FF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0D58F2] shadow-xs hover:border-[#0D58F2]/50 dark:border-[#2A3B68] dark:bg-[#182442] dark:text-[#67E8F9]"
            >
              <FileText className="h-3 w-3" aria-hidden="true" />
              <span>Invoices</span>
            </Link>
          </div>

          <form onSubmit={handleQuickPaySubmit} className="mt-4 space-y-3">
            <div className="rounded-xl border border-[#CFE1FF] bg-white/95 p-3 shadow-xs dark:border-[#283963] dark:bg-[#10182C]">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Amount</span>
                <span className="font-mono">
                  Available: {walletBalanceDisplay} QMS
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#D4E4FF] bg-[#F2F7FF] px-2.5 py-1 text-xs font-semibold text-[#0F172A] shadow-xs dark:border-[#2B3D6B] dark:bg-[#16213E] dark:text-[#F1F5FC]">
                  <QmsTokenLogo className="h-4 w-4 rounded" />
                  <span>QMS</span>
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={quickAmount}
                  onChange={(e) => setQuickAmount(e.target.value)}
                  aria-label="Quick Pay Amount in QMS"
                  placeholder="0.00"
                  className="min-w-0 flex-1 bg-transparent text-right font-mono text-xl font-bold text-[#0F172A] placeholder:text-slate-400 focus:outline-none dark:text-[#F1F5FC] dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#CFE1FF] bg-white/95 p-3 shadow-xs dark:border-[#283963] dark:bg-[#10182C]">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Recipient Address</span>
                <span className="font-mono">Chain #{QMS_TESTNET.chainId}</span>
              </div>
              <input
                type="text"
                value={quickRecipient}
                onChange={(e) => setQuickRecipient(e.target.value)}
                aria-label="Quick Pay Recipient Address"
                placeholder="0x recipient address…"
                className="mt-2 w-full bg-transparent font-mono text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="submit"
                className="flex-1 rounded-full bg-gradient-to-r from-[#0D58F2] to-[#6D5DF6] text-xs font-semibold text-white"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {onCorrectChain ? "Review & Send QMS" : "Open QMS Pay"}
                </span>
              </Button>
              {!onCorrectChain ? <WalletControls /> : null}
            </div>
          </form>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-200/80 pt-3 text-[11px]">
            <Link
              href="/pay?tab=memo"
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-[#F8FAFF] py-1.5 font-medium text-slate-700 hover:border-[#0D58F2]/40 hover:text-[#0D58F2]"
            >
              <Lock className="h-3 w-3 text-[#0D58F2]" />
              <span>Memo</span>
            </Link>
            <Link
              href="/strategy"
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-[#F8FAFF] py-1.5 font-medium text-slate-700 hover:border-[#6D5DF6]/40 hover:text-[#6D5DF6]"
            >
              <FlaskConical className="h-3 w-3 text-[#6D5DF6]" />
              <span>Strategy</span>
            </Link>
            <Link
              href="/governance"
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-[#F8FAFF] py-1.5 font-medium text-slate-700 hover:border-[#6D5DF6]/40 hover:text-[#6D5DF6]"
            >
              <Vote className="h-3 w-3 text-[#6D5DF6]" />
              <span>Vote</span>
            </Link>
          </div>
        </Card>
      </div>

      {/* =====================================================================
          ROW 2: 4 CORE LIVE TELEMETRY METRICS
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-[#C5DCFF] bg-[linear-gradient(150deg,#EAF2FF_0%,#F6FAFF_100%)] p-4 dark:border-[#293B66] dark:bg-none dark:bg-[#141E36]">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Network Status</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0D58F2]/12 dark:bg-[#0D58F2]/25">
              <Radio className="h-4 w-4 text-[#0D58F2] dark:text-[#67E8F9]" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 font-mono text-xl font-bold text-[#0F172A] dark:text-[#F1F5FC]">
            {networkLabel}
          </p>
          <Badge variant="outline" className="mt-2 border-[#BFD8FF] bg-white/85 text-[10px] dark:border-[#2A3B68] dark:bg-[#182442] dark:text-slate-300">
            {head ? `Latency ${formatDurationMs(head.latencyMs)}` : "Syncing…"}
          </Badge>
        </Card>

        <Card className="border-[#C5DCFF] bg-[linear-gradient(150deg,#FFFFFF_0%,#EDF4FF_100%)] p-4 dark:border-[#293B66] dark:bg-none dark:bg-[#141E36]">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Latest Block Height</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0D58F2]/12 dark:bg-[#0D58F2]/25">
              <Blocks className="h-4 w-4 text-[#0D58F2] dark:text-[#67E8F9]" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#0F172A] dark:text-[#F1F5FC]">
            <AnimatedNumber
              value={latestHeightNum}
              prefix="#"
              fallback="—"
            />
          </p>
          <Badge variant="cyan" className="mt-2 text-[10px]">
            {lastUpdatedAt ? formatRelativeTime(lastUpdatedAt) : "Live"}
          </Badge>
        </Card>

        <Card className="border-[#D0D7FF] bg-[linear-gradient(150deg,#EEF1FF_0%,#F7F9FF_100%)] p-4 dark:border-[#293B66] dark:bg-none dark:bg-[#141E36]">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Transaction Activity</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6D5DF6]/12 dark:bg-[#6D5DF6]/25">
              <CheckCircle2 className="h-4 w-4 text-[#6D5DF6] dark:text-[#A78BFA]" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#0F172A] dark:text-[#F1F5FC]">
            <AnimatedNumber
              value={stats?.transactionsToday ?? null}
              fallback="—"
            />{" "}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">today</span>
          </p>
          <Badge variant="outline" className="mt-2 border-[#C7D2FE] bg-white/85 text-[10px] dark:border-[#2A3B68] dark:bg-[#182442] dark:text-slate-300">
            {stats?.totalTransactions !== null &&
            stats?.totalTransactions !== undefined
              ? `${stats.totalTransactions.toLocaleString("en-US")} total`
              : "Explorer stats"}
          </Badge>
        </Card>

        <Card className="border-[#C5E4E8] bg-[linear-gradient(150deg,#FFFFFF_0%,#EBF7FA_100%)] p-4 dark:border-[#293B66] dark:bg-none dark:bg-[#141E36]">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Finality Status</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/12 dark:bg-emerald-500/20">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#0F172A] dark:text-[#F1F5FC]">
            <AnimatedNumber value={finalizedNum} prefix="#" fallback="—" />
          </p>
          <Badge variant="success" className="mt-2 text-[10px]">
            {finalityLag !== null
              ? `${finalityLag} blocks behind`
              : "Finalized"}
          </Badge>
        </Card>
      </div>

      {/* =====================================================================
          ROW 3: LIVE BLOCK FEED
         ===================================================================== */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck
                className="h-4 w-4 text-[#0D58F2]"
                aria-hidden="true"
              />
              <span>Live Block Feed</span>
            </CardTitle>
            <CardDescription>
              Latest verified blocks from {QMS_TESTNET.name}.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 rounded-full border-slate-200 bg-white text-xs text-[#0F172A]"
            >
              <a
                href={QMS_TESTNET.faucetUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Droplets
                  className="h-3.5 w-3.5 text-[#0D58F2]"
                  aria-hidden="true"
                />
                <span>Get Test QMS</span>
              </a>
            </Button>
            <Link
              href="/intelligence"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0D58F2] hover:text-[#6D5DF6]"
            >
              <span>Block Intelligence</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {loadingIntel && recentBlocks.length === 0 ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : recentBlocks.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">
              Recent block stream temporarily unavailable. Check RPC status in
              the header.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-[#F8FAFF]">
              {recentBlocks.slice(0, 6).map((b) => (
                <div
                  key={b.hash || b.height}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors hover:bg-white"
                >
                  <div className="flex items-center gap-3">
                    <a
                      href={getExplorerBlockUrl(b.height)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono font-semibold text-[#0D58F2] hover:underline"
                    >
                      <span>#{b.height.toLocaleString("en-US")}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <span className="text-slate-500">
                      {formatRelativeTime(b.timestamp)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[#0F172A]">
                      {b.transactionsCount} txs
                    </span>
                    <Badge
                      variant={
                        b.finality === "finalized" ? "success" : "outline"
                      }
                      className="text-[10px]"
                    >
                      {b.finality}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <FeatureHelpStrip featureIds={["dashboard"]} />
    </div>
  );
}
