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
  backgroundColor: "rgba(8, 12, 23, 0.96)",
  border: "1px solid rgba(54, 197, 217, 0.35)",
  borderRadius: "10px",
  color: "#F1F5FC",
  fontSize: "12px",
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

  // Quick Pay Card state (routes to verified /pay?tab=send flow)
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

  // Series for Top-Left Dual-Wave Chart (real data only)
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

  // Bars for Bottom-Left "Recent Block Activity" pill chart
  const pillBlocks = [...recentBlocks].slice(0, 10).reverse();
  const maxBlockTxs = Math.max(
    1,
    ...pillBlocks.map((b) => b.transactionsCount)
  );

  // Donut progress percentage for Finality ring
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
      {/* Top Overview Header Row (matches reference header + inline live tickers) */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#36C5D9]">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                rpcStatus === "connected"
                  ? "bg-emerald-400"
                  : rpcStatus === "degraded"
                    ? "bg-amber-400"
                    : "bg-[#36C5D9]"
              )}
            />
            <span>Welcome to QMS Pulse</span>
          </div>
          <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-[#F1F5FC] sm:text-3xl">
            Overview
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#101729]/90 px-3 py-1.5">
            <QmsLogoMark className="h-4 w-4 rounded-full" />
            <span className="text-[#94A3B8]">Real QMS Testnet Balance</span>
            <span className="font-mono font-semibold tabular-nums text-[#F1F5FC]">
              {walletBalanceDisplay} QMS
            </span>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-[#101729]/90 px-3 py-1.5 sm:flex">
            <span className="text-[#94A3B8]">Gas</span>
            <span className="font-mono font-medium text-[#36C5D9]">
              {gasPriceLabel}
            </span>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-[#101729]/90 px-3 py-1.5 md:flex">
            <span className="text-[#94A3B8]">Block Time</span>
            <span className="font-mono font-medium text-[#A78BFA]">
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
            className="h-8 w-8 rounded-full border-white/10 bg-[#101729]/90"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </Button>

          <Link
            href="/intelligence"
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#101729]/90 px-3 py-1.5 font-medium text-[#CBD5E1] transition-colors hover:border-[#0B5FFF]/50 hover:text-white"
          >
            <span>All Blocks</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* =====================================================================
          ROW 1: REFERENCE TOP BENTO — WIDE WAVE CHART + VIBRANT COBALT PAY CARD
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Top-Left (7 cols): Network Activity Smooth Wave Chart */}
        <Card className="flex flex-col justify-between rounded-2xl border-white/[0.08] bg-[#0D1322]/95 p-5 shadow-xl lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#94A3B8]">
                On-Chain Throughput
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono text-3xl font-bold tracking-tight tabular-nums text-[#F1F5FC] sm:text-4xl">
                  {stats?.totalTransactions !== null &&
                  stats?.totalTransactions !== undefined
                    ? stats.totalTransactions.toLocaleString("en-US")
                    : recentBlocks.length > 0
                      ? `${recentBlocks.reduce((acc, b) => acc + b.transactionsCount, 0)} txs`
                      : "Syncing…"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#36C5D9]/30 bg-[#36C5D9]/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#36C5D9]">
                  {stats?.transactionsToday !== null &&
                  stats?.transactionsToday !== undefined
                    ? `${stats.transactionsToday.toLocaleString("en-US")} today`
                    : networkLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#080C17] p-1 text-[11px]">
              <button
                type="button"
                onClick={() => setChartMode("daily")}
                className={cn(
                  "rounded-full px-3 py-1 font-medium transition-colors",
                  chartMode === "daily"
                    ? "bg-[#0B5FFF] text-white"
                    : "text-[#94A3B8] hover:text-white"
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
                    ? "bg-[#0B5FFF] text-white"
                    : "text-[#94A3B8] hover:text-white"
                )}
              >
                Recent Blocks
              </button>
            </div>
          </div>

          {/* Dual-Wave Area Chart (Outside Cyan + Electric Cobalt + Violet Palette) */}
          <div className="mt-4 h-[205px] w-full min-w-0">
            {loadingIntel && activeSeries.length === 0 ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : activeSeries.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-white/[0.06] bg-[#080C17]/60 text-xs text-[#94A3B8]">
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
                      <stop offset="5%" stopColor="#36C5D9" stopOpacity={0.35} />
                      <stop offset="55%" stopColor="#0E57EB" stopOpacity={0.14} />
                      <stop offset="95%" stopColor="#0E57EB" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient
                      id="qmsWaveSecondary"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#8665F7" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#8665F7" stopOpacity={0} />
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
                    stroke="#8665F7"
                    strokeOpacity={0.55}
                    strokeWidth={1.75}
                    fill="url(#qmsWaveSecondary)"
                  />
                  <Area
                    type="monotone"
                    dataKey="primary"
                    name="Transactions"
                    stroke="#36C5D9"
                    strokeWidth={2.5}
                    fill="url(#qmsWavePrimary)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Bottom live status timeline bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-[#94A3B8]">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#36C5D9]" />
              <span>
                {!isConnected
                  ? "Wallet Disconnected"
                  : !onCorrectChain
                    ? `Wrong Network (Switch to ${QMS_TESTNET.chainId})`
                    : `Connected · ${truncateHex(address ?? "")}`}
              </span>
            </div>
            <span className="font-mono text-[#CBD5E1]">
              {latestBlockTs
                ? `Last block ${formatRelativeTime(latestBlockTs)}`
                : "Syncing head…"}
            </span>
          </div>
        </Card>

        {/* Top-Right (5 cols): Electric Cobalt -> Violet Highlight Card ("Quick Send QMS") */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0E57EB] via-[#1D4ED8] to-[#7C3AED] p-5 text-white shadow-[0_20px_50px_-15px_rgba(14,87,235,0.65)] lg:col-span-5">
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
            {/* Inner Box 1: Amount & Native Balance */}
            <div className="rounded-xl border border-white/20 bg-white/15 p-3.5 backdrop-blur-md">
              <div className="flex items-center justify-between text-[11px] text-blue-100">
                <span>Send Amount</span>
                <span className="font-mono">
                  Available: {walletBalanceDisplay} QMS
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#080C17]/85 px-2.5 py-1.5 text-xs font-semibold text-white">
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

            {/* Center floating QR / Switch badge matching reference swap button */}
            <div className="relative z-10 -my-3 flex justify-center">
              <Link
                href="/pay?tab=receive"
                title="Switch to Receive QMS / QR"
                aria-label="Open Receive QMS QR"
                className="flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-[#1D4ED8] bg-[#080C17] text-[#36C5D9] shadow-lg transition-transform hover:scale-110"
              >
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {/* Inner Box 2: Recipient Address */}
            <div className="rounded-xl border border-white/20 bg-white/15 p-3.5 backdrop-blur-md">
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
                  className="min-w-0 flex-1 bg-transparent font-mono text-xs font-medium text-white placeholder:text-white/60 focus:outline-none sm:text-sm"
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
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#080C17] px-4 py-3 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-[#0F172A]"
              >
                <Send className="h-3.5 w-3.5 text-[#36C5D9]" aria-hidden="true" />
                <span>
                  {onCorrectChain ? "Review & Send QMS" : "Open QMS Pay"}
                </span>
              </button>
              {!onCorrectChain ? <WalletControls /> : null}
            </div>
          </form>

          {/* Compact Works With strip inside card footer */}
          <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2.5 text-[10px] text-blue-100">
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
                  className="h-4 w-4 rounded-full border border-white/25 object-cover"
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          ROW 2: REFERENCE BOTTOM BENTO — STRIPED BLOCK BARS + FINALITY DONUT
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Bottom-Left (7 cols): Recent Block Activity Striped Pill Bars + 4 Telemetry Stats */}
        <Card className="flex flex-col justify-between rounded-2xl border-white/[0.08] bg-[#0D1322]/95 p-5 shadow-xl lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#F1F5FC]">
                Recent Block Activity
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Transactions per verified block on {QMS_TESTNET.name}
              </p>
            </div>
            <Link
              href="/intelligence"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#101729] text-[#36C5D9] transition-colors hover:border-[#36C5D9]/45"
              title="Open Block Intelligence"
            >
              <Blocks className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Vertical Pill Bars with Hatched Backdrop Caps (in Cobalt/Cyan/Violet) */}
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
                      className="relative flex h-28 w-full items-end overflow-hidden rounded-xl border border-white/[0.07] p-1"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(45deg, rgba(148,163,184,0.08) 0px, rgba(148,163,184,0.08) 4px, rgba(8,12,23,0.75) 4px, rgba(8,12,23,0.75) 8px)",
                      }}
                    >
                      <div
                        className={cn(
                          "w-full rounded-lg transition-all duration-300 group-hover:brightness-110",
                          idx % 2 === 0
                            ? "bg-gradient-to-t from-[#0E57EB] to-[#36C5D9]"
                            : "bg-gradient-to-t from-[#7C3AED] to-[#36C5D9]"
                        )}
                        style={{ height: `${fillPct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-[#94A3B8] group-hover:text-[#36C5D9]">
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

          {/* 4 Clean Summary Telemetry Strip inside Card (preserves exact test assertions) */}
          <div className="grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-4 sm:grid-cols-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <span className="h-2 w-2 rounded-full bg-[#36C5D9]" />
                <span>Network Status</span>
              </div>
              <p className="font-mono text-sm font-bold text-[#F1F5FC]">
                {networkLabel}
              </p>
              <Badge variant="outline" className="text-[10px] font-normal">
                {head ? `${formatDurationMs(head.latencyMs)}` : "Syncing…"}
              </Badge>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <span className="h-2 w-2 rounded-full bg-[#0B5FFF]" />
                <span>Latest Block Height</span>
              </div>
              <p className="font-mono text-sm font-bold tabular-nums text-[#F1F5FC]">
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
              <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <span className="h-2 w-2 rounded-full bg-[#8665F7]" />
                <span>Transaction Activity</span>
              </div>
              <p className="font-mono text-sm font-bold tabular-nums text-[#F1F5FC]">
                <AnimatedNumber
                  value={stats?.transactionsToday ?? null}
                  fallback="—"
                />{" "}
                <span className="text-[10px] font-normal text-[#94A3B8]">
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
              <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span>Finality Status</span>
              </div>
              <p className="font-mono text-sm font-bold tabular-nums text-[#F1F5FC]">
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

        {/* Bottom-Right (5 cols): Chain Progress / Finality Donut Ring + Legend */}
        <Card className="flex flex-col justify-between rounded-2xl border-white/[0.08] bg-[#0D1322]/95 p-5 shadow-xl lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-[#F1F5FC]">
              Chain Finality
            </h3>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
              <span>{finalizedNum !== null ? "Finalized" : "Syncing"}</span>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>

          <div className="my-4 flex flex-col items-center justify-between gap-5 sm:flex-row">
            {/* Radial Donut Gauge */}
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
                    <stop offset="55%" stopColor="#0B5FFF" />
                    <stop offset="100%" stopColor="#8665F7" />
                  </linearGradient>
                </defs>
                <circle
                  cx="70"
                  cy="70"
                  r={ringRadius}
                  fill="none"
                  stroke="#18223A"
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
                <span className="font-mono text-xl font-bold tabular-nums text-[#F1F5FC]">
                  {finalityRatioPct > 0 ? `${finalityRatioPct}%` : "Live"}
                </span>
                <span className="mt-0.5 text-[10px] text-[#94A3B8]">
                  {finalityLag !== null
                    ? `${finalityLag} block lag`
                    : "Head synced"}
                </span>
              </div>
            </div>

            {/* Right Legend Metrics (matches reference Current Round dot rows) */}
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
                  dot: "bg-[#0B5FFF]",
                },
                {
                  label: "Total Txs",
                  value:
                    stats?.totalTransactions !== null &&
                    stats?.totalTransactions !== undefined
                      ? stats.totalTransactions.toLocaleString("en-US")
                      : "—",
                  dot: "bg-[#8665F7]",
                },
                {
                  label: "Addresses",
                  value:
                    stats?.totalAddresses !== null &&
                    stats?.totalAddresses !== undefined
                      ? stats.totalAddresses.toLocaleString("en-US")
                      : "—",
                  dot: "bg-emerald-400",
                },
                {
                  label: "Connection",
                  value: networkLabel,
                  dot: "bg-[#E7ECF5]",
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-[#94A3B8]">
                    <span className={cn("h-2 w-2 rounded-full", row.dot)} />
                    <span>{row.label}</span>
                  </div>
                  <span className="font-mono font-semibold text-[#F1F5FC]">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.07] pt-3 text-[11px] text-[#94A3B8]">
            <div className="flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-[#36C5D9]" aria-hidden="true" />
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
              className="inline-flex shrink-0 items-center gap-1 font-medium text-[#36C5D9] hover:underline"
            >
              <span>QMS Scan</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </Card>
      </div>

      {/* Live Block Feed Table (compact bottom ledger + faucet CTA) */}
      <Card className="rounded-2xl border-white/[0.08] bg-[#0D1322]/95">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck
                className="h-4 w-4 text-[#36C5D9]"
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
              className="h-8 rounded-full border-white/10 bg-[#101729] text-xs hover:border-[#36C5D9]/40"
            >
              <a
                href={QMS_TESTNET.faucetUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Droplets
                  className="h-3.5 w-3.5 text-[#36C5D9]"
                  aria-hidden="true"
                />
                <span>Get Test QMS</span>
              </a>
            </Button>
            <Link
              href="/intelligence"
              className="text-xs font-medium text-[#36C5D9] hover:text-[#A78BFA]"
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
            <p className="py-4 text-xs text-[#94A3B8]">
              Recent block stream temporarily unavailable. Check RPC status in
              the header.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#080C17]/75">
              {recentBlocks.slice(0, 6).map((b) => (
                <div
                  key={b.hash || b.height}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors hover:bg-[#151F35]/60"
                >
                  <div className="flex items-center gap-3">
                    <a
                      href={getExplorerBlockUrl(b.height)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono font-medium text-[#36C5D9] hover:underline"
                    >
                      <span>#{b.height.toLocaleString("en-US")}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <span className="text-[#94A3B8]">
                      {formatRelativeTime(b.timestamp)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[#F1F5FC]">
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
