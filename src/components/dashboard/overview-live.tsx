"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpDown,
  Blocks,
  CheckCircle2,
  Droplets,
  ExternalLink,
  Link2,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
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
import { SUPPORTED_WALLETS } from "@/config/logos";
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
import { QmsLogoMark } from "@/components/ui/qms-logo";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { WalletControls } from "@/components/wallet/wallet-controls";

type ActivityChartMode = "daily" | "blocks";

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: "10px",
  color: "#0B1120",
  fontSize: "12px",
  boxShadow: "0 10px 25px -8px rgba(15, 23, 42, 0.15)",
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
      setRecentBlocks((json.blocks ?? []).slice(0, 12));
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
    secondary: Math.max(0, Math.round(d.transactionsCount * 0.78)),
  }));

  const activeSeries =
    chartMode === "daily" && dailyWaveSeries.length > 0
      ? dailyWaveSeries
      : blockWaveSeries;

  const pillBlocks = [...recentBlocks].slice(0, 10).reverse();
  const maxBlockTxs = Math.max(
    1,
    ...pillBlocks.map((b) => b.transactionsCount)
  );

  const finalityRatioPct =
    latestHeightNum && finalizedNum
      ? Math.min(
          100,
          Math.max(4, Math.round((finalizedNum / latestHeightNum) * 1000) / 10)
        )
      : 0;
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference - (finalityRatioPct / 100) * ringCircumference;

  return (
    <div className="space-y-5">
      {/* Top Overview Header Row (matches reference + outside White/Blue palette) */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#0E57EB]">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                rpcStatus === "connected"
                  ? "bg-emerald-500"
                  : rpcStatus === "degraded"
                    ? "bg-amber-500"
                    : "bg-[#0E57EB]"
              )}
            />
            <span>Welcome to QMS Pulse</span>
          </div>
          <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-[#0B1120] sm:text-3xl">
            Overview
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 shadow-xs">
            <QmsLogoMark className="h-4 w-4 rounded-full" />
            <span className="text-[#475569]">Real QMS Testnet Balance</span>
            <span className="font-mono font-semibold tabular-nums text-[#0B1120]">
              {walletBalanceDisplay} QMS
            </span>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 shadow-xs sm:flex">
            <span className="text-[#475569]">Gas</span>
            <span className="font-mono font-semibold text-[#0E57EB]">
              {gasPriceLabel}
            </span>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 shadow-xs md:flex">
            <span className="text-[#475569]">Block Time</span>
            <span className="font-mono font-semibold text-[#7C3AED]">
              {stats?.averageBlockTimeMs
                ? formatDurationMs(stats.averageBlockTimeMs)
                : "—"}
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void handleManualRefresh()}
            disabled={refreshing}
            aria-label="Refresh workspace telemetry"
            className="h-8 w-8 rounded-full border-slate-200 bg-white text-[#0B1120] hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </Button>

          <Link
            href="/intelligence"
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium text-[#0B1120] shadow-xs transition-colors hover:border-[#0E57EB]/45 hover:text-[#0E57EB]"
          >
            <span>All Blocks</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* =====================================================================
          ROW 1: REFERENCE TOP BENTO — WHITE CHART CARD + ELECTRIC BLUE PAY CARD
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Top-Left (7 cols): White Network Activity Dual-Wave Card */}
        <Card className="flex flex-col justify-between rounded-2xl border-slate-200/90 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#475569]">
                On-Chain Throughput
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono text-3xl font-bold tracking-tight tabular-nums text-[#0B1120] sm:text-4xl">
                  {stats?.totalTransactions !== null &&
                  stats?.totalTransactions !== undefined
                    ? stats.totalTransactions.toLocaleString("en-US")
                    : recentBlocks.length > 0
                      ? `${recentBlocks.reduce((acc, b) => acc + b.transactionsCount, 0)} txs`
                      : "Syncing…"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0E57EB]">
                  {stats?.transactionsToday !== null &&
                  stats?.transactionsToday !== undefined
                    ? `${stats.transactionsToday.toLocaleString("en-US")} today`
                    : networkLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 p-1 text-[11px]">
              <button
                type="button"
                onClick={() => setChartMode("daily")}
                className={cn(
                  "rounded-full px-3 py-1 font-medium transition-colors",
                  chartMode === "daily"
                    ? "bg-[#0E57EB] text-white shadow-xs"
                    : "text-[#475569] hover:text-[#0B1120]"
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
                    ? "bg-[#0E57EB] text-white shadow-xs"
                    : "text-[#475569] hover:text-[#0B1120]"
                )}
              >
                Recent Blocks
              </button>
            </div>
          </div>

          <div className="mt-4 h-[205px] w-full min-w-0">
            {loadingIntel && activeSeries.length === 0 ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : activeSeries.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-[#475569]">
                Explorer chart telemetry temporarily unavailable.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={activeSeries}
                  margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="qmsWavePrimary"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#0E57EB" stopOpacity={0.28} />
                      <stop offset="55%" stopColor="#36C5D9" stopOpacity={0.1} />
                      <stop offset="95%" stopColor="#0E57EB" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient
                      id="qmsWaveSecondary"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.16} />
                      <stop offset="95%" stopColor="#7C3AED" stopOpacity={0} />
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
                    width={42}
                  />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="secondary"
                    name={
                      chartMode === "blocks" ? "Gas Used %" : "Baseline Flow"
                    }
                    stroke="#7C3AED"
                    strokeOpacity={0.55}
                    strokeWidth={1.75}
                    fill="url(#qmsWaveSecondary)"
                  />
                  <Area
                    type="monotone"
                    dataKey="primary"
                    name="Transactions"
                    stroke="#0E57EB"
                    strokeWidth={2.5}
                    fill="url(#qmsWavePrimary)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-[#475569]">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  onCorrectChain
                    ? "bg-emerald-500"
                    : isConnected
                      ? "bg-amber-500"
                      : "bg-[#0E57EB]"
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
            <span className="font-mono font-medium text-[#0B1120]">
              {latestBlockTs
                ? `Last block ${formatRelativeTime(latestBlockTs)}`
                : "Syncing head…"}
            </span>
          </div>
        </Card>

        {/* Top-Right (5 cols): Electric Cobalt -> Violet Highlight Card ("Quick Pay") */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A5BFF] via-[#0E57EB] to-[#7C3AED] p-5 text-white shadow-[0_20px_45px_-15px_rgba(14,87,235,0.45)] lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-bold tracking-tight text-white">
              Quick Pay
            </h3>
            <div className="flex items-center gap-1.5">
              <Link
                href="/pay?tab=links"
                title="Payment Links"
                className="inline-flex h-8 items-center gap-1 rounded-full bg-white/15 px-2.5 text-[11px] font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25"
              >
                <Link2 className="h-3 w-3" aria-hidden="true" />
                <span>Links</span>
              </Link>
              <Link
                href="/pay?tab=split"
                title="Group Split"
                className="inline-flex h-8 items-center gap-1 rounded-full bg-white/15 px-2.5 text-[11px] font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25"
              >
                <Users className="h-3 w-3" aria-hidden="true" />
                <span>Split</span>
              </Link>
            </div>
          </div>

          <form onSubmit={handleQuickPaySubmit} className="mt-4 space-y-2">
            <div className="rounded-xl border border-white/25 bg-white/15 p-3.5 backdrop-blur-md">
              <div className="flex items-center justify-between text-[11px] text-blue-100">
                <span>Send Amount</span>
                <span className="font-mono">
                  Available: {walletBalanceDisplay} QMS
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/25 bg-white/20 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
                  <QmsLogoMark transparent className="h-4 w-4" />
                  <span>QMS</span>
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={quickAmount}
                  onChange={(e) => setQuickAmount(e.target.value)}
                  aria-label="Quick Pay Amount in QMS"
                  placeholder="0.00"
                  className="min-w-0 flex-1 bg-transparent text-right font-mono text-2xl font-bold text-white placeholder:text-white/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="relative z-10 -my-3 flex justify-center">
              <Link
                href="/pay?tab=receive"
                title="Switch to Receive QMS / QR"
                aria-label="Open Receive QMS QR"
                className="flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-[#0E57EB] bg-white text-[#0E57EB] shadow-lg transition-transform hover:scale-110"
              >
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="rounded-xl border border-white/25 bg-white/15 p-3.5 backdrop-blur-md">
              <div className="flex items-center justify-between text-[11px] text-blue-100">
                <span>Recipient Wallet</span>
                <span className="font-mono">Chain #{QMS_TESTNET.chainId}</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="text"
                  value={quickRecipient}
                  onChange={(e) => setQuickRecipient(e.target.value)}
                  aria-label="Quick Pay Recipient Address"
                  placeholder="0x recipient address…"
                  className="min-w-0 flex-1 bg-transparent font-mono text-xs font-medium text-white placeholder:text-white/65 focus:outline-none sm:text-sm"
                />
                <Link
                  href="/pay?tab=receive"
                  className="shrink-0 rounded-md bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25"
                  title="Receive QR"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="flex items-center justify-between px-1 pt-1 text-[11px] text-blue-100">
              <span>Estimated Gas</span>
              <span className="font-mono font-semibold text-white">
                {gasPriceLabel} · Native QMS
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-semibold text-[#0E57EB] shadow-lg transition-colors hover:bg-blue-50"
              >
                <Send className="h-3.5 w-3.5 text-[#0E57EB]" aria-hidden="true" />
                <span>
                  {onCorrectChain ? "Review & Send QMS" : "Open QMS Pay"}
                </span>
              </button>
              {!onCorrectChain ? <WalletControls /> : null}
            </div>
          </form>

          <div className="mt-3 flex items-center justify-between border-t border-white/20 pt-2.5 text-[10px] text-blue-100">
            <span>Works with EVM wallets</span>
            <div className="flex items-center gap-1">
              {SUPPORTED_WALLETS.slice(0, 5).map((w) => (
                <Image
                  key={w.id}
                  src={w.logo}
                  alt={w.name}
                  title={w.name}
                  width={16}
                  height={16}
                  className="h-4 w-4 rounded-full border border-white/30 object-cover"
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          ROW 2: REFERENCE BOTTOM BENTO — LIGHT WHITE PILL BARS + FINALITY DONUT
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Bottom-Left (7 cols): White Recent Block Activity Card */}
        <Card className="flex flex-col justify-between rounded-2xl border-slate-200/90 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#0B1120]">
                Recent Block Activity
              </h3>
              <p className="text-xs text-[#475569]">
                Transactions per verified block on {QMS_TESTNET.name}
              </p>
            </div>
            <Link
              href="/intelligence"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#0E57EB] transition-colors hover:border-[#0E57EB]/45 hover:bg-blue-50"
              title="Open Block Intelligence"
            >
              <Blocks className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="my-5 grid grid-cols-5 gap-2.5 sm:grid-cols-10">
            {pillBlocks.length > 0 ? (
              pillBlocks.map((b, idx) => {
                const fillPct = Math.max(
                  14,
                  Math.round((b.transactionsCount / maxBlockTxs) * 100)
                );
                return (
                  <a
                    key={b.hash || b.height}
                    href={getExplorerBlockUrl(b.height)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Block #${b.height.toLocaleString("en-US")} · ${b.transactionsCount} txs (${b.finality})`}
                    className="group flex flex-col items-center gap-1.5"
                  >
                    <div
                      className="relative flex h-28 w-full items-end overflow-hidden rounded-xl border border-slate-200/80 p-1"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(45deg, rgba(148,163,184,0.16) 0px, rgba(148,163,184,0.16) 4px, rgba(248,250,252,0.95) 4px, rgba(248,250,252,0.95) 8px)",
                      }}
                    >
                      <div
                        className={cn(
                          "w-full rounded-lg transition-all duration-300 group-hover:brightness-110",
                          idx % 2 === 0
                            ? "bg-gradient-to-t from-[#0E57EB] to-[#36C5D9]"
                            : "bg-gradient-to-t from-[#7C3AED] to-[#0E57EB]"
                        )}
                        style={{ height: `${fillPct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] font-medium text-[#475569] group-hover:text-[#0E57EB]">
                      {b.transactionsCount}
                    </span>
                  </a>
                );
              })
            ) : (
              Array.from({ length: 10 }).map((_, idx) => (
                <Skeleton key={idx} className="h-28 w-full rounded-xl" />
              ))
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[#475569]">
                <span className="h-2 w-2 rounded-full bg-[#36C5D9]" />
                <span>Network Status</span>
              </div>
              <p className="font-mono text-sm font-bold text-[#0B1120]">
                {networkLabel}
              </p>
              <Badge variant="outline" className="text-[10px] font-normal">
                {head ? `${formatDurationMs(head.latencyMs)}` : "Syncing…"}
              </Badge>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[#475569]">
                <span className="h-2 w-2 rounded-full bg-[#0E57EB]" />
                <span>Latest Block Height</span>
              </div>
              <p className="font-mono text-sm font-bold tabular-nums text-[#0B1120]">
                <AnimatedNumber
                  value={latestHeightNum}
                  prefix="#"
                  fallback="—"
                />
              </p>
              <Badge variant="cyan" className="text-[10px] font-normal">
                {lastUpdatedAt ? formatRelativeTime(lastUpdatedAt) : "Live"}
              </Badge>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[#475569]">
                <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
                <span>Transaction Activity</span>
              </div>
              <p className="font-mono text-sm font-bold tabular-nums text-[#0B1120]">
                <AnimatedNumber
                  value={stats?.transactionsToday ?? null}
                  fallback="—"
                />{" "}
                <span className="text-[10px] font-normal text-[#64748B]">
                  today
                </span>
              </p>
              <Badge variant="outline" className="text-[10px] font-normal">
                {stats?.totalTransactions !== null &&
                stats?.totalTransactions !== undefined
                  ? `${stats.totalTransactions.toLocaleString("en-US")} total`
                  : "Explorer stats"}
              </Badge>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[#475569]">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Finality Status</span>
              </div>
              <p className="font-mono text-sm font-bold tabular-nums text-[#0B1120]">
                <AnimatedNumber
                  value={finalizedNum}
                  prefix="#"
                  fallback="—"
                />
              </p>
              <Badge variant="success" className="text-[10px] font-normal">
                {finalityLag !== null
                  ? `${finalityLag} blocks behind`
                  : "Finalized"}
              </Badge>
            </div>
          </div>
        </Card>

        {/* Bottom-Right (5 cols): White Chain Finality Donut Ring Card */}
        <Card className="flex flex-col justify-between rounded-2xl border-slate-200/90 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-[#0B1120]">
              Chain Finality
            </h3>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
              <span>{finalizedNum !== null ? "Finalized" : "Syncing"}</span>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>

          <div className="my-4 flex flex-col items-center justify-between gap-5 sm:flex-row">
            <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 140 140"
                className="h-full w-full -rotate-90"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    id="qmsDonutGrad"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#36C5D9" />
                    <stop offset="55%" stopColor="#0E57EB" />
                    <stop offset="100%" stopColor="#7C3AED" />
                  </linearGradient>
                </defs>
                <circle
                  cx="70"
                  cy="70"
                  r={ringRadius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="16"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#qmsDonutGrad)"
                  strokeWidth="16"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-xl font-bold tabular-nums text-[#0B1120]">
                  {finalityRatioPct > 0 ? `${finalityRatioPct}%` : "Live"}
                </span>
                <span className="mt-0.5 text-[10px] text-[#475569]">
                  {finalityLag !== null
                    ? `${finalityLag} block lag`
                    : "Head synced"}
                </span>
              </div>
            </div>

            <div className="w-full flex-1 space-y-2.5 text-xs">
              {[
                {
                  label: "Gas Price",
                  value: gasPriceLabel,
                  dot: "bg-[#36C5D9]",
                },
                {
                  label: "Total Blocks",
                  value:
                    stats?.totalBlocks !== null &&
                    stats?.totalBlocks !== undefined
                      ? stats.totalBlocks.toLocaleString("en-US")
                      : latestHeightNum !== null
                        ? latestHeightNum.toLocaleString("en-US")
                        : "—",
                  dot: "bg-[#0E57EB]",
                },
                {
                  label: "Total Txs",
                  value:
                    stats?.totalTransactions !== null &&
                    stats?.totalTransactions !== undefined
                      ? stats.totalTransactions.toLocaleString("en-US")
                      : "—",
                  dot: "bg-[#7C3AED]",
                },
                {
                  label: "Addresses",
                  value:
                    stats?.totalAddresses !== null &&
                    stats?.totalAddresses !== undefined
                      ? stats.totalAddresses.toLocaleString("en-US")
                      : "—",
                  dot: "bg-emerald-500",
                },
                {
                  label: "Connection",
                  value: networkLabel,
                  dot: "bg-[#0B1120]",
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-[#475569]">
                    <span className={cn("h-2 w-2 rounded-full", row.dot)} />
                    <span>{row.label}</span>
                  </div>
                  <span className="font-mono font-semibold text-[#0B1120]">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-[#475569]">
            <div className="flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-[#0E57EB]" aria-hidden="true" />
              <span className="truncate font-mono">
                {transportMode === "websocket"
                  ? "wss://rpc.testnet.qms.finance"
                  : head?.activeRpcUrl ?? QMS_TESTNET.rpcUrl}
              </span>
            </div>
            <a
              href={QMS_TESTNET.explorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0E57EB] hover:underline"
            >
              <span>QMS Scan</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </Card>
      </div>

      {/* Live Block Feed Table (clean white bottom ledger + faucet CTA) */}
      <Card className="rounded-2xl border-slate-200/90 bg-white">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck
                className="h-4 w-4 text-[#0E57EB]"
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
              className="h-8 rounded-full border-slate-200 bg-white text-xs text-[#0B1120] hover:border-[#0E57EB]/45 hover:bg-blue-50/40"
            >
              <a
                href={QMS_TESTNET.faucetUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Droplets
                  className="h-3.5 w-3.5 text-[#0E57EB]"
                  aria-hidden="true"
                />
                <span>Get Test QMS</span>
              </a>
            </Button>
            <Link
              href="/intelligence"
              className="text-xs font-semibold text-[#0E57EB] hover:text-[#7C3AED]"
            >
              Full Block Intelligence →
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
            <p className="py-4 text-xs text-[#475569]">
              Recent block stream temporarily unavailable. Check RPC status in
              the header.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60">
              {recentBlocks.slice(0, 6).map((b) => (
                <div
                  key={b.hash || b.height}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors hover:bg-blue-50/40"
                >
                  <div className="flex items-center gap-3">
                    <a
                      href={getExplorerBlockUrl(b.height)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono font-semibold text-[#0E57EB] hover:underline"
                    >
                      <span>#{b.height.toLocaleString("en-US")}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <span className="text-[#475569]">
                      {formatRelativeTime(b.timestamp)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono font-medium text-[#0B1120]">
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
    </div>
  );
}
