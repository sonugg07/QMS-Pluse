"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Blocks,
  ChevronRight,
  Cpu,
  ExternalLink,
  FlaskConical,
  KeyRound,
  Lock,
  RefreshCw,
  Shield,
  ShieldCheck,
  TrendingUp,
  Vote,
  Wallet,
  Zap,
} from "lucide-react";
import { getExplorerBlockUrl, QMS_TESTNET } from "@/config/network";
import type { ExplorerBlockItem, ExplorerStats } from "@/lib/explorer";
import {
  formatDurationMs,
  formatGweiValue,
  formatRelativeTime,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import { QmsLogoMark } from "@/components/ui/qms-logo";
import { FaqSection } from "@/components/help/faq-section";
import { HowItWorksSection } from "@/components/help/how-it-works-section";

type ShowcaseTab = "pay" | "strategy" | "governance";

const SOLUTION_ITEMS: readonly {
  readonly id: ShowcaseTab;
  readonly title: string;
  readonly href: string;
  readonly bullets: readonly string[];
  readonly pill: string;
  readonly stageTitle: string;
  readonly stageSubtitle: string;
}[] = [
  {
    id: "pay",
    title: "QMS Pay & Privacy",
    href: "/pay",
    bullets: [
      "Direct native QMS transfers with address, balance, and live gas validation.",
      "Client-side AES-256-GCM Encrypted Memos & Private Invoices (#key= URL fragment).",
      "Verified finality status reporting without fabricating quantum wallet proofs.",
    ],
    pill: "AES-256-GCM · On-Chain Finality",
    stageTitle: "Private & Verified QMS Settlement",
    stageSubtitle:
      "Plaintext notes stay locally encrypted in your browser while native QMS transfers settle cleanly on Chain 19480.",
  },
  {
    id: "strategy",
    title: "Strategy Lab",
    href: "/strategy",
    bullets: [
      "Review transparent 7, 30, and 90-day QMS lock terms before confirmation.",
      "Deploy or connect verified QmsStrategyVault smart contracts on Chain 19480.",
      "No simulated APY rates — rewards are capped strictly by the funded on-chain pool.",
    ],
    pill: "Verified Vault Bytecode · Chain 19480",
    stageTitle: "QmsStrategyVault Time-Locks",
    stageSubtitle:
      "Principal remains locked until the unlock timestamp, and funded pool balances stay publicly auditable on-chain.",
  },
  {
    id: "governance",
    title: "Governance & Rewards",
    href: "/governance",
    bullets: [
      "Stake QMS for checkpoint-verified voting power that blocks last-minute swings.",
      "Vote For, Against, or Abstain once per proposal directly through QmsGovernanceRewards.",
      "Pre-funded participation reward pool — zero unlimited token minting.",
    ],
    pill: "Snapshot Power · Funded Pool Only",
    stageTitle: "Community Voting & Participation",
    stageSubtitle:
      "Transparent on-chain proposal tracking and claimable treasury allocations backed by real contract verification.",
  },
];

export function LandingPage() {
  const { head, rpcStatus, wsConnected } = useQmsPulse();
  const [stats, setStats] = useState<ExplorerStats | null>(null);
  const [recentBlocks, setRecentBlocks] = useState<ExplorerBlockItem[]>([]);
  const [loadingIntel, setLoadingIntel] = useState(true);
  const [intelUnavailable, setIntelUnavailable] = useState(false);
  const [activeSolution, setActiveSolution] = useState<ShowcaseTab>("pay");

  useEffect(() => {
    let active = true;
    async function loadSummary() {
      try {
        const res = await fetch("/api/network/intelligence", {
          cache: "no-store",
        });
        if (!res.ok) {
          if (active) setIntelUnavailable(true);
          return;
        }
        const json = (await res.json()) as {
          explorerStats?: ExplorerStats | null;
          blocks?: ExplorerBlockItem[];
        };
        if (active) {
          setStats(json.explorerStats ?? null);
          setRecentBlocks((json.blocks ?? []).slice(0, 4));
          setIntelUnavailable(
            !json.explorerStats && (!json.blocks || json.blocks.length === 0)
          );
        }
      } catch {
        if (active) setIntelUnavailable(true);
      } finally {
        if (active) setLoadingIntel(false);
      }
    }
    void loadSummary();
    return () => {
      active = false;
    };
  }, []);

  const latestBlockNum = head
    ? Number(head.latestBlockNumber)
    : recentBlocks[0]?.height ?? null;

  const finalizedNum =
    head?.finalizedBlockNumber !== null &&
    head?.finalizedBlockNumber !== undefined
      ? Number(head.finalizedBlockNumber)
      : stats?.finalizedBlockNumber ?? null;

  const gasLabel = head ? formatGweiValue(head.gasPriceWei) : null;
  const currentSolution =
    SOLUTION_ITEMS.find((s) => s.id === activeSolution) ?? SOLUTION_ITEMS[0]!;

  return (
    <div className="w-full overflow-x-hidden bg-[#F8FAFF] text-[#0F172A]">
      {/* =====================================================================
          1. HERO WAVE SECTION — RESTORED 5-COIN ARC (USDC · BTC · QMS · USDT · WETH)
         ===================================================================== */}
      <section className="relative">
        <div className="relative overflow-hidden bg-[linear-gradient(135deg,#0A34AE_0%,#1B63FA_45%,#5246E5_82%,#4C9BFF_100%)] pb-20 pt-10 sm:pb-24 sm:pt-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_20%,rgba(56,189,248,0.26),transparent_48%),radial-gradient(circle_at_80%_25%,rgba(167,139,250,0.32),transparent_50%),radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.2),transparent_60%)]"
          />

          {/* Curved 5-Token Arc Matching Reference Screenshot 3 */}
          <div className="relative z-10 mx-auto flex max-w-4xl items-center justify-center gap-3 px-4 sm:gap-7">
            <div className="animate-qms-float flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/65 bg-white/25 p-1.5 shadow-lg backdrop-blur-md sm:h-16 sm:w-16">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/tokens/usdc.png"
                alt="USDC"
                className="h-full w-full rounded-full object-cover"
              />
            </div>

            <div
              className="animate-qms-float-tilt flex h-14 w-14 -translate-y-2 items-center justify-center rounded-full border-2 border-white/75 bg-white/30 p-1.5 shadow-xl backdrop-blur-md sm:h-20 sm:w-20"
              style={{ animationDelay: "0.35s" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/tokens/btc.png"
                alt="BTC"
                className="h-full w-full rounded-full object-cover"
              />
            </div>

            {/* Center QMS Hero Coin with Rotating Halo */}
            <div className="relative -translate-y-4">
              <div
                aria-hidden="true"
                className="animate-qms-orbit-slow pointer-events-none absolute -inset-2.5 rounded-full border border-dashed border-white/45"
              />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full border-[3px] border-white bg-gradient-to-br from-[#090F20] via-[#131F40] to-[#1E2E63] p-2.5 shadow-[0_20px_50px_rgba(9,14,27,0.45)] sm:h-28 sm:w-28 sm:p-3">
                <QmsLogoMark
                  transparent
                  className="h-full w-full"
                />
              </div>
            </div>

            <div
              className="animate-qms-float flex h-14 w-14 -translate-y-2 items-center justify-center rounded-full border-2 border-white/75 bg-white/30 p-1.5 shadow-xl backdrop-blur-md sm:h-20 sm:w-20"
              style={{ animationDelay: "0.7s" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/tokens/usdt.png"
                alt="USDT"
                className="h-full w-full rounded-full object-cover"
              />
            </div>

            <div
              className="animate-qms-float-tilt flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/65 bg-white/25 p-1.5 shadow-lg backdrop-blur-md sm:h-16 sm:w-16"
              style={{ animationDelay: "1.05s" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/tokens/weth.png"
                alt="WETH"
                className="h-full w-full rounded-full object-cover"
              />
            </div>
          </div>

          {/* Smooth Translucent Wave Transition Into Crisp #F8FAFF */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 120"
            preserveAspectRatio="none"
            className="pointer-events-none absolute bottom-0 left-0 h-14 w-full sm:h-20"
          >
            <path
              d="M0,64 C320,120 560,12 960,64 C1180,92 1340,76 1440,56 L1440,120 L0,120 Z"
              fill="#FFFFFF"
              fillOpacity="0.38"
            />
            <path
              d="M0,84 C360,28 720,118 1120,66 C1280,46 1380,68 1440,78 L1440,120 L0,120 Z"
              fill="#F8FAFF"
            />
          </svg>
        </div>

        {/* Hero Typography + Pill Action Bar */}
        <div className="relative mx-auto -mt-4 max-w-4xl px-4 pb-12 text-center sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm">
            <QmsLogoMark className="h-4 w-4 rounded" />
            <span>{QMS_TESTNET.name}</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono font-semibold text-[#0D58F2]">
              Chain ID {QMS_TESTNET.chainId}
            </span>
          </div>

          <h1 className="mt-5 text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl lg:text-6xl">
            Payments. Privacy.{" "}
            <span className="bg-gradient-to-r from-[#0D58F2] via-[#4F5CF5] to-[#6D5DF6] bg-clip-text text-transparent">
              Powered by QMS.
            </span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Explore the QMS ecosystem in one place. Make payments, manage
            strategies, participate in governance, and track network activity —
            all through one simple platform.
          </p>

          <div className="mx-auto mt-7 flex w-fit flex-wrap items-center justify-center gap-2 rounded-full border border-slate-200/90 bg-white p-1.5 shadow-[0_12px_36px_-14px_rgba(13,88,242,0.22)]">
            <Button
              asChild
              size="lg"
              className="rounded-full bg-[#0F172A] bg-none px-7 font-semibold text-white hover:bg-[#1E293B]"
            >
              <Link href="/dashboard">
                <span>Launch App</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>

            <Button
              asChild
              size="lg"
              variant="ghost"
              className="rounded-full px-6 font-semibold text-slate-700 hover:bg-slate-100 hover:text-[#0D58F2]"
            >
              <Link href="/intelligence">
                <Blocks className="h-4 w-4 text-[#0D58F2]" aria-hidden="true" />
                <span>Explore Network</span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. LIVE TELEMETRY STRIP
         ===================================================================== */}
      <section className="px-4 pb-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider text-slate-700">
              Live QMS Testnet Telemetry
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-slate-700 shadow-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  rpcStatus === "connected"
                    ? "bg-emerald-500"
                    : rpcStatus === "offline"
                      ? "bg-red-500"
                      : "bg-[#0D58F2]"
                }`}
              />
              {wsConnected
                ? "WebSocket Live"
                : rpcStatus === "offline"
                  ? "Network Unavailable"
                  : "HTTPS RPC"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="qms-bento-light rounded-2xl border border-slate-200/80 p-5">
              <p className="text-xs font-medium text-slate-500">
                Latest Block Height
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
                <AnimatedNumber
                  value={latestBlockNum}
                  prefix="#"
                  fallback={loadingIntel ? "Loading…" : "Unavailable"}
                />
              </p>
            </div>

            <div className="qms-bento-light rounded-2xl border border-slate-200/80 p-5">
              <p className="text-xs font-medium text-slate-500">
                Finalized Block
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0D58F2]">
                <AnimatedNumber
                  value={finalizedNum}
                  prefix="#"
                  fallback={loadingIntel ? "Loading…" : "Unavailable"}
                />
              </p>
            </div>

            <div className="qms-bento-light rounded-2xl border border-slate-200/80 p-5">
              <p className="text-xs font-medium text-slate-500">
                Average Block Time
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
                {stats?.averageBlockTimeMs
                  ? formatDurationMs(stats.averageBlockTimeMs)
                  : gasLabel
                    ? `Gas ${gasLabel}`
                    : loadingIntel
                      ? "Loading…"
                      : "Unavailable"}
              </p>
            </div>

            <div className="qms-bento-light rounded-2xl border border-slate-200/80 p-5">
              <p className="text-xs font-medium text-slate-500">
                Transactions Today
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#6D5DF6]">
                {stats?.transactionsToday !== null &&
                stats?.transactionsToday !== undefined
                  ? stats.transactionsToday.toLocaleString("en-US")
                  : loadingIntel
                    ? "Loading…"
                    : "Unavailable"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. 2x2 BENTO ECOSYSTEM SHOWCASE (Exact Match to Screenshot 1)
         ===================================================================== */}
      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-8 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-600 shadow-xs">
              <span>Welcome to QMS Pulse</span>
              <span className="h-1.5 w-1.5 rounded-full bg-[#0D58F2]" />
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
              Next-gen QMS workspace
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Built to empower every QMS Testnet participant with verifiable
              on-chain tools
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* TOP LEFT BENTO (3-Orb Pill Tray + Core Modules) */}
            <div className="qms-bento-light flex flex-col justify-between rounded-3xl border border-slate-200/80 p-6 sm:p-8 lg:col-span-7">
              <div className="flex justify-center py-4">
                <div className="relative flex items-center justify-center rounded-full border border-slate-200/80 bg-white px-6 py-4 shadow-[0_12px_32px_-12px_rgba(13,88,242,0.18)]">
                  <div className="flex -space-x-3">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#0D58F2] text-white shadow-lg ring-4 ring-white sm:h-16 sm:w-16">
                      <RefreshCw className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div className="z-10 flex h-14 w-14 items-center justify-center rounded-full bg-[#0F172A] text-white shadow-lg ring-4 ring-white sm:h-16 sm:w-16">
                      <Cpu className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#6D5DF6] text-white shadow-lg ring-4 ring-white sm:h-16 sm:w-16">
                      <Blocks className="h-6 w-6" aria-hidden="true" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <h3 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  Evolving beyond fragmented tools
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Manage native QMS transfers, review Strategy Lab time-locks,
                  and participate in snapshot-verified governance inside one
                  unified testnet workspace.
                </p>

                <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
                  <Link
                    href="/pay"
                    className="inline-flex items-center gap-1 text-[#0D58F2] hover:underline"
                  >
                    <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>QMS Pay</span>
                  </Link>
                  <Link
                    href="/strategy"
                    className="inline-flex items-center gap-1 text-[#6D5DF6] hover:underline"
                  >
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Strategy Lab</span>
                  </Link>
                  <Link
                    href="/governance"
                    className="inline-flex items-center gap-1 text-[#0F172A] hover:text-[#0D58F2] hover:underline"
                  >
                    <Vote className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Governance &amp; Rewards</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* TOP RIGHT BENTO (Mission + Floating Tilted Tiles) */}
            <div className="qms-bento-light relative flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/80 p-6 sm:p-8 lg:col-span-5">
              <p className="max-w-xs text-sm font-medium leading-relaxed text-slate-700">
                Our mission is to equip QMS Testnet participants with
                transparent, verified tools to move value and track blocks live.
              </p>

              {/* Floating Curved Flow Tiles Matching Screenshot 1 */}
              <div className="relative mt-6 h-48 w-full">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 360 180"
                  className="pointer-events-none absolute inset-0 h-full w-full text-slate-200"
                  fill="none"
                >
                  <path
                    d="M0 30 Q 140 20 170 90 T 360 140"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M0 110 Q 110 80 180 120 T 360 70"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                </svg>

                <div className="absolute left-20 top-2 flex h-10 w-10 rotate-12 items-center justify-center rounded-xl bg-[#0F172A] text-white shadow-md">
                  <Zap className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="absolute left-8 top-20 flex h-10 w-10 -rotate-12 items-center justify-center rounded-xl bg-[#6D5DF6] text-white shadow-md">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="absolute right-12 top-14 flex h-11 w-11 rotate-6 items-center justify-center rounded-xl bg-[#0D58F2] text-white shadow-md">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="absolute bottom-2 left-28 flex h-10 w-10 -rotate-6 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-md">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
            </div>

            {/* BOTTOM LEFT BENTO (Quick Launch CTA Card) */}
            <div className="qms-bento-light flex flex-col justify-between rounded-3xl border border-slate-200/80 p-6 sm:p-8 lg:col-span-5">
              <p className="text-sm font-medium leading-relaxed text-slate-700">
                Join QMS Pulse and explore Chain {QMS_TESTNET.chainId}—real-time
                RPC telemetry, encrypted invoices, and verifiable smart contract
                tools built for everyone.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button
                  asChild
                  size="lg"
                  className="rounded-full bg-[#0D58F2] bg-none px-6 font-semibold text-white shadow-md hover:bg-[#0A49D1]"
                >
                  <Link href="/dashboard">
                    <span>Launch App</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Link
                  href="/intelligence"
                  className="text-xs font-semibold text-slate-600 hover:text-[#0D58F2]"
                >
                  View Block Explorer →
                </Link>
              </div>
            </div>

            {/* BOTTOM RIGHT BENTO (Centered Dark QMS Medallion) */}
            <div className="qms-bento-light relative flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/80 p-6 sm:p-8 lg:col-span-7">
              <div className="relative flex items-center justify-center py-4">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-slate-200 to-transparent"
                />
                <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-2xl bg-[#0F172A] p-3 shadow-[0_18px_40px_rgba(15,23,42,0.22)]">
                  <QmsLogoMark className="h-full w-full rounded-xl" />
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <h3 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  Built on verified on-chain receipts
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Every payment, strategy lock, and vote verifies against QMS
                  Testnet RPC and QMS Scan—never fabricating APYs, balances, or
                  fake transaction activity.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. DEDICATED QUANTUM + PRIVACY SECTION (Landing Showcase Only)
         ===================================================================== */}
      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="qms-gradient-border qms-bento-light mx-auto max-w-6xl overflow-hidden rounded-3xl border border-slate-200/90 p-6 sm:p-9">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#6D5DF6]/25 bg-gradient-to-r from-[#0D58F2]/10 to-[#6D5DF6]/12 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#5B4CE6]">
                <Lock className="h-3.5 w-3.5 text-[#0D58F2]" aria-hidden="true" />
                <span>Quantum + Privacy</span>
              </div>

              <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                Client-side payment privacy and honest finality verification
              </h2>

              <p className="text-sm leading-relaxed text-slate-600">
                Dedicated privacy protection without extra navigation clutter—<strong>Quantum + Privacy</strong>{" "}
                remains integrated directly inside <strong>QMS Pay</strong> in the app
                for private memos, encrypted invoices, and real RPC finality checks.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  asChild
                  size="sm"
                  className="rounded-full bg-gradient-to-r from-[#0D58F2] to-[#6D5DF6] px-5 text-xs font-semibold text-white shadow-sm hover:opacity-95"
                >
                  <Link href="/pay?tab=memo">
                    <span>Open Privacy Inside QMS Pay</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-[11px] text-slate-600">
                  Integrated inside QMS Pay
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
              <div className="rounded-2xl border border-slate-200/90 bg-[#F8FAFF] p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D58F2]/12 text-[#0D58F2]">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#0F172A]">
                  AES-256-GCM Memos &amp; Invoices
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Memos and private invoice notes are encrypted locally with
                  PBKDF2-SHA256 before saving off-chain. Invoice secrets sit in
                  the <code className="text-[#0D58F2]">#key=</code> URL fragment
                  and never touch public calldata.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/90 bg-[#F8FAFF] p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6D5DF6]/12 text-[#6D5DF6]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#0F172A]">
                  Transparent Finality Boundaries
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Real block confirmations and finalized head status are queried
                  from QMS Testnet RPC, while standard EVM ECDSA wallet
                  signatures are honestly disclosed without fake quantum claims.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          5. ROYAL BLUE "OUR SOLUTION" SECTION (Exact Match to Screenshot 2)
         ===================================================================== */}
      <section className="qms-royal-surface relative px-4 py-20 text-white sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col items-center text-center">
            {/* Top Stylized Angled Capsule Track + Crystal Emblem (Screenshot 2) */}
            <div className="relative flex flex-col items-center">
              <div className="relative flex h-20 w-44 -rotate-6 items-center justify-between rounded-full border border-white/30 bg-gradient-to-br from-white/25 to-white/5 px-5 shadow-[0_20px_50px_rgba(4,20,70,0.45)] backdrop-blur-md">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-[#6D5DF6] p-1.5 shadow-lg">
                  <QmsLogoMark className="h-full w-full rounded-lg" />
                </div>
                <div className="h-4 w-4 rounded-full bg-white/80 shadow-[0_0_16px_rgba(255,255,255,0.9)]" />
              </div>

              <a
                href="#solution-showcase"
                className="-mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-4 py-1 text-xs font-semibold text-white shadow-sm backdrop-blur-md hover:bg-white/25"
              >
                <span>Our Solution</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            <h2 className="mt-6 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
              Our Solution streamlines QMS transactions, ensuring effortless
              adoption for everyone.
            </h2>

            {/* Two Side Blurbs + Center 3D Coin-Slot Down Medallion (Screenshot 2) */}
            <div className="mt-10 grid w-full max-w-5xl grid-cols-1 items-center gap-8 text-left text-sm text-white/85 md:grid-cols-[1fr_auto_1fr]">
              <p className="leading-relaxed">
                QMS Pulse removes complex setup for QMS Testnet transfers,
                client-side AES-256-GCM memos, and private invoices—verifying
                settlements cleanly against Chain {QMS_TESTNET.chainId}.
              </p>

              {/* Center Coin-Slot Pedestal */}
              <a
                href="#solution-showcase"
                aria-label="Scroll to interactive showcase"
                className="group relative mx-auto flex flex-col items-center"
              >
                <div className="flex h-14 w-14 translate-y-3 items-center justify-center rounded-full border-2 border-white/75 bg-gradient-to-br from-[#38BDF8] via-[#2563EB] to-[#6D5DF6] text-white shadow-xl transition-transform group-hover:translate-y-4">
                  <ArrowDown className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="flex h-12 w-32 items-end justify-center rounded-[28px] border border-white/35 bg-gradient-to-b from-white/25 to-white/10 pb-2 shadow-[0_18px_36px_rgba(4,20,70,0.35)] backdrop-blur-md">
                  <div className="flex gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-white/80" />
                    <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
                    <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
                    <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
                  </div>
                </div>
              </a>

              <p className="leading-relaxed">
                Built for daily testnet participants, builders, and governance
                voters who expect honest contract status and live WebSocket
                block telemetry.
              </p>
            </div>
          </div>

          <div
            id="solution-showcase"
            className="mt-14 grid grid-cols-1 gap-6 rounded-3xl border border-white/20 bg-white/[0.08] p-5 shadow-2xl backdrop-blur-md lg:grid-cols-12 lg:p-7"
          >
            <div className="space-y-3 lg:col-span-5">
              {SOLUTION_ITEMS.map((item) => {
                const isActive = item.id === activeSolution;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-2xl border transition-colors duration-150",
                      isActive
                        ? "border-white/35 bg-white/15"
                        : "border-white/10 bg-white/[0.04] hover:bg-white/[0.08]"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveSolution(item.id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                    >
                      <span className="text-sm font-semibold text-white">
                        {item.title}
                      </span>
                      <ChevronRight
                        className={cn(
                          "h-4 w-4 shrink-0 text-white/80 transition-transform",
                          isActive && "rotate-90 text-white"
                        )}
                        aria-hidden="true"
                      />
                    </button>

                    {isActive ? (
                      <div className="space-y-2 border-t border-white/10 px-4 pb-4 pt-3 text-xs leading-relaxed text-white/90">
                        <ul className="space-y-1.5">
                          {item.bullets.map((bullet, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#A5F3FC]" />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-white/25 bg-gradient-to-br from-[#0F2878]/90 via-[#1C3DA8]/85 to-[#4432B3]/85 p-6 text-center shadow-[0_24px_60px_rgba(8,20,74,0.38)] backdrop-blur-xl lg:col-span-7">
              <div className="flex items-center justify-between text-[11px] text-white/80">
                <span className="font-mono font-semibold text-[#67E8F9]">
                  {QMS_TESTNET.name} · #{QMS_TESTNET.chainId}
                </span>
                <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-white">
                  {currentSolution.pill}
                </span>
              </div>

              <div className="my-8 flex flex-col items-center">
                <div className="relative flex h-28 w-28 items-center justify-center rounded-full border border-white/30 bg-[radial-gradient(circle,rgba(56,189,248,0.32)_0%,rgba(109,93,246,0.24)_58%,transparent_100%)] p-5 shadow-[0_0_50px_rgba(56,189,248,0.28)]">
                  <QmsLogoMark className="h-14 w-14 rounded-2xl border border-white/20 shadow-lg" />
                </div>

                <h3 className="mt-6 text-xl font-bold text-white">
                  {currentSolution.stageTitle}
                </h3>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-white/80 sm:text-sm">
                  {currentSolution.stageSubtitle}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-white/15 pt-4">
                <div className="flex items-center gap-1.5">
                  {SOLUTION_ITEMS.map((dot) => (
                    <button
                      key={dot.id}
                      type="button"
                      aria-label={`Preview ${dot.title}`}
                      onClick={() => setActiveSolution(dot.id)}
                      className={cn(
                        "h-1.5 rounded-full transition-all",
                        dot.id === activeSolution
                          ? "w-6 bg-[#67E8F9]"
                          : "w-2 bg-white/30 hover:bg-white/55"
                      )}
                    />
                  ))}
                </div>

                <Link
                  href={currentSolution.href}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A5F3FC] hover:text-white"
                >
                  <span>Open {currentSolution.title}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          6. UNIFIED LIGHT BAND: BLOCK INTELLIGENCE PREVIEW + COMPACT HOW IT WORKS + FAQ
         ===================================================================== */}
      <div className="bg-[#F8FAFF] text-[#0F172A]">
        <section className="px-4 pb-12 pt-14 sm:px-6 lg:px-8">
          <div className="qms-bento-light mx-auto max-w-6xl rounded-3xl border border-slate-200/90 p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
                  <ShieldCheck
                    className="h-5 w-5 text-[#0D58F2]"
                    aria-hidden="true"
                  />
                  <span>Block Intelligence Preview</span>
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Recent verified blocks streamed directly from{" "}
                  {QMS_TESTNET.name}.
                </p>
              </div>
              <Link
                href="/intelligence"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0D58F2] hover:border-[#0D58F2]/40 hover:text-[#6D5DF6]"
              >
                <span>Open Full Explorer</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-5">
              {loadingIntel ? (
                <p className="py-4 text-xs text-slate-500">
                  Fetching latest QMS Testnet blocks…
                </p>
              ) : intelUnavailable || recentBlocks.length === 0 ? (
                <p className="py-4 text-xs text-slate-500">
                  Live block preview temporarily unavailable from QMS Scan API.
                </p>
              ) : (
                <div className="divide-y divide-slate-200/75 overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
                  {recentBlocks.map((block) => (
                    <div
                      key={block.hash || block.height}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-slate-50/80"
                    >
                      <div className="flex items-center gap-3">
                        <a
                          href={getExplorerBlockUrl(block.height)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-semibold text-[#0D58F2] hover:underline"
                        >
                          <span>#{block.height.toLocaleString("en-US")}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                        <span className="text-slate-500">
                          {formatRelativeTime(block.timestamp)}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-mono font-semibold text-[#0F172A]">
                          {block.transactionsCount} txs
                        </span>
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                            block.finality === "finalized"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-100 text-slate-600"
                          )}
                        >
                          {block.finality}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="px-4 pb-12 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <HowItWorksSection
              id="how-it-works"
              variant="light"
              layout="tabs"
              defaultOpenId="pay"
              showFeatureFaqs
            />
          </div>
        </section>

        <section className="px-4 pb-14 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <FaqSection
              id="faq"
              variant="light"
              layout="compact-grid"
              showCategoryFilter
            />
          </div>
        </section>

        {/* Royal Blue Final CTA Card */}
        <section className="px-4 pb-20 sm:px-6 lg:px-8">
          <div className="qms-royal-surface relative mx-auto max-w-6xl overflow-hidden rounded-3xl px-6 py-14 text-center text-white shadow-2xl">
            <div className="relative z-10 mx-auto flex max-w-xl flex-col items-center space-y-4">
              <QmsLogoMark className="h-14 w-14 rounded-2xl border-2 border-white/30 shadow-xl" />
              <h2 className="text-2xl font-bold tracking-tight sm:text-4xl">
                Ready to enter QMS Pulse?
              </h2>
              <p className="text-sm text-white/85">
                Connect your EVM wallet on {QMS_TESTNET.name} to access private
                payments, lock strategies, governance voting, and live network
                telemetry.
              </p>
              <Button
                asChild
                size="lg"
                className="mt-2 rounded-full border border-white/25 bg-[#090E1B] bg-none px-8 font-semibold text-white shadow-lg hover:bg-[#151F35]"
              >
                <Link href="/dashboard">
                  <span>Launch App</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
