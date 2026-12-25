"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  Blocks,
  Cpu,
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
import { useAccount, useBalance } from "wagmi";
import { getExplorerBlockUrl, QMS_TESTNET } from "@/config/network";
import { SUPPORTED_WALLETS } from "@/config/logos";
import type { ExplorerBlockItem, ExplorerStats } from "@/lib/explorer";
import {
  formatDurationMs,
  formatQms,
  formatRelativeTime,
} from "@/lib/format";
import { truncateHex } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { MetricCard } from "@/components/dashboard/metric-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { WalletControls } from "@/components/wallet/wallet-controls";
import { useToast } from "@/components/ui/toast";

export function OverviewLiveMetrics() {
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
  const [loadingIntel, setLoadingIntel] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/network/intelligence", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        explorerStats?: ExplorerStats | null;
        blocks?: ExplorerBlockItem[];
      };
      setStats(json.explorerStats ?? null);
      setRecentBlocks((json.blocks ?? []).slice(0, 6));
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

  return (
    <div className="space-y-6">
      {/* Welcome Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#36C5D9]">
            <span
              className={`h-2 w-2 rounded-full ${
                rpcStatus === "connected"
                  ? "bg-emerald-400"
                  : rpcStatus === "degraded"
                    ? "bg-amber-400"
                    : "bg-[#36C5D9]"
              }`}
            />
            <span>
              {QMS_TESTNET.name} (Chain #{QMS_TESTNET.chainId})
            </span>
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#F1F5FC] sm:text-3xl">
            Welcome to QMS Pulse
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            One unified portal for QMS Testnet payments, group splits, and
            real-time block intelligence.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void handleManualRefresh()}
            disabled={refreshing}
            aria-label="Refresh workspace telemetry"
            className="border-white/10 bg-[#101729]/90"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </Button>
          <Button
            asChild
            variant="secondary"
            size="sm"
            className="border border-white/10 bg-[#101729]/90 hover:border-[#36C5D9]/40"
          >
            <a
              href={QMS_TESTNET.faucetUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Droplets className="h-3.5 w-3.5 text-[#36C5D9]" aria-hidden="true" />
              <span>Get Test QMS</span>
              <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
            </a>
          </Button>
        </div>
      </div>

      {/* Asymmetric 2-Column Hero Grid: Holdings Card + 2x2 Quick Action Tiles */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
        {/* Left: Real QMS Testnet Holdings Card */}
        <Card className="qms-gradient-border flex flex-col justify-between p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Image
                  src="/qms-pulse-logo.jpg"
                  alt="QMS"
                  width={20}
                  height={20}
                  className="h-5 w-5 rounded-md object-cover"
                />
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Real QMS Testnet Balance
                </p>
              </div>
              <div className="mt-3 flex items-baseline gap-2.5">
                <span className="font-mono text-4xl font-bold tracking-tight tabular-nums text-[#F1F5FC] sm:text-5xl">
                  {walletBalanceDisplay}
                </span>
                <span className="font-mono text-sm font-semibold text-[#36C5D9]">
                  {QMS_TESTNET.nativeCurrency.symbol}
                </span>
              </div>
            </div>

            <Badge variant="outline" className="font-mono text-[11px]">
              {latestBlockTs
                ? `Last block ${formatRelativeTime(latestBlockTs)}`
                : "Syncing head…"}
            </Badge>
          </div>

          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#090E1B]/75 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    onCorrectChain
                      ? "bg-emerald-400"
                      : isConnected
                        ? "bg-amber-400"
                        : "bg-[#94A3B8]"
                  }`}
                />
                <span className="text-[#CBD5E1]">
                  {!isConnected
                    ? "Wallet Disconnected"
                    : !onCorrectChain
                      ? `Wrong Network (Switch to ${QMS_TESTNET.chainId})`
                      : `Connected · ${truncateHex(address ?? "")}`}
                </span>
              </div>
              <span className="font-mono text-[#94A3B8]">
                Block:{" "}
                {latestHeightNum !== null
                  ? `#${latestHeightNum.toLocaleString("en-US")}`
                  : "—"}{" "}
                · QMS Native Gas
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {onCorrectChain ? (
                  <>
                    <Button
                      asChild
                      size="sm"
                      className="bg-gradient-to-r from-[#8665F7] to-[#6E4EE8] text-[#F1F5FC] hover:opacity-95"
                    >
                      <Link href="/pay?tab=send">
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Send QMS</span>
                      </Link>
                    </Button>
                    <Button asChild variant="secondary" size="sm">
                      <Link href="/pay?tab=receive">
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Receive / QR</span>
                      </Link>
                    </Button>
                  </>
                ) : (
                  <WalletControls />
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="mr-1 text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
                  Works with
                </span>
                {SUPPORTED_WALLETS.slice(0, 6).map((w) => (
                  <Image
                    key={w.id}
                    src={w.logo}
                    alt={w.name}
                    title={w.name}
                    width={18}
                    height={18}
                    className="h-[18px] w-[18px] rounded-sm border border-white/10 object-cover opacity-85"
                  />
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Right: 2x2 Quick Action Tiles */}
        <div className="grid grid-cols-2 gap-3.5">
          {[
            {
              title: "Pay",
              subtitle: "Send QMS & QR",
              href: "/pay?tab=send",
              icon: Send,
              iconClass: "bg-[#36C5D9]/15 text-[#36C5D9] border-[#36C5D9]/30",
            },
            {
              title: "Links",
              subtitle: "Payment Requests",
              href: "/pay?tab=links",
              icon: Link2,
              iconClass: "bg-[#8665F7]/20 text-[#A78BFA] border-[#8665F7]/35",
            },
            {
              title: "Split",
              subtitle: "Group Bill Settlement",
              href: "/pay?tab=split",
              icon: Users,
              iconClass: "bg-[#A78BFA]/15 text-[#A78BFA] border-[#A78BFA]/30",
            },
            {
              title: "Analytics",
              subtitle: "Blocks & Finality",
              href: "/intelligence",
              icon: Cpu,
              iconClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <Link
                key={tile.title}
                href={tile.href}
                className="qms-glass group flex flex-col justify-between rounded-xl border border-white/[0.08] p-4 transition-all duration-150 hover:border-[#8665F7]/40 hover:bg-[#18243E]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${tile.iconClass}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <Badge variant="success" className="text-[10px] font-semibold">
                    LIVE
                  </Badge>
                </div>
                <div className="mt-5">
                  <p className="text-sm font-semibold text-[#F1F5FC] group-hover:text-white">
                    {tile.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                    {tile.subtitle}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Live QMS Testnet Connection Banner */}
      <div className="qms-glass flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] px-4 py-3.5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#36C5D9]/30 bg-[#36C5D9]/10 text-[#36C5D9]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F1F5FC]">
              Live {QMS_TESTNET.name} Connection
            </p>
            <p className="truncate font-mono text-[11px] text-[#94A3B8]">
              {transportMode === "websocket"
                ? `Streaming WebSocket newHeads via ${QMS_TESTNET.wsRpcUrl}`
                : `Synced via ${head?.activeRpcUrl ?? QMS_TESTNET.rpcUrl}`}
            </p>
          </div>
        </div>

        <Button
          asChild
          variant="outline"
          size="sm"
          className="shrink-0 border-white/10 bg-[#090E1B]/80 text-xs hover:border-[#36C5D9]/40"
        >
          <a
            href={QMS_TESTNET.explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>Open QMS Scan Explorer</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </Button>
      </div>

      {/* 4-Card Telemetry Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Network Status"
          value={networkLabel}
          statusLabel={
            head
              ? `Chain ${head.chainId} · ${formatDurationMs(head.latencyMs)}`
              : "Connecting…"
          }
          statusVariant={
            rpcStatus === "connected"
              ? "success"
              : rpcStatus === "degraded"
                ? "warning"
                : rpcStatus === "offline"
                  ? "destructive"
                  : "outline"
          }
          icon={<Radio className="h-4 w-4" aria-hidden="true" />}
        />

        <MetricCard
          title="Latest Block Height"
          value="—"
          numericValue={latestHeightNum}
          numericPrefix="#"
          statusLabel={
            lastUpdatedAt
              ? `Updated ${formatRelativeTime(lastUpdatedAt)}`
              : "Syncing RPC…"
          }
          statusVariant={rpcStatus === "connected" ? "cyan" : "outline"}
          icon={<Blocks className="h-4 w-4" aria-hidden="true" />}
        />

        <MetricCard
          title="Transaction Activity"
          value="—"
          numericValue={stats?.transactionsToday ?? null}
          unit="today"
          loading={loadingIntel && !stats}
          statusLabel={
            stats?.totalTransactions !== null &&
            stats?.totalTransactions !== undefined
              ? `${stats.totalTransactions.toLocaleString("en-US")} total txs`
              : "Explorer stats unavailable"
          }
          statusVariant={stats ? "cyan" : "outline"}
          icon={<Activity className="h-4 w-4" aria-hidden="true" />}
        />

        <MetricCard
          title="Finality Status"
          value="—"
          numericValue={finalizedNum}
          numericPrefix="#"
          loading={loadingIntel && finalizedNum === null}
          statusLabel={
            finalityLag !== null
              ? `${finalityLag} block${finalityLag === 1 ? "" : "s"} behind · ${
                  stats?.averageBlockTimeMs
                    ? `${formatDurationMs(stats.averageBlockTimeMs)} cadence`
                    : "live"
                }`
              : "Awaiting finalized block"
          }
          statusVariant={finalizedNum !== null ? "success" : "outline"}
          icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      {/* Live Block Feed */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm">Live Block Feed</CardTitle>
            <CardDescription>
              Latest verified blocks from {QMS_TESTNET.name}.
            </CardDescription>
          </div>
          <Link
            href="/intelligence"
            className="text-xs font-medium text-[#36C5D9] hover:text-[#A78BFA]"
          >
            Full Block Intelligence →
          </Link>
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
            <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#090E1B]/55">
              {recentBlocks.map((b) => (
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
