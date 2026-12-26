"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Blocks,
  ChevronRight,
  ExternalLink,
  FlaskConical,
  KeyRound,
  Lock,
  ShieldCheck,
  Vote,
  Wallet,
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

const ORBITING_COINS = [
  {
    symbol: "USDC",
    src: "/logos/tokens/usdc.png",
    positionClass: "-top-5 left-1/2 -translate-x-1/2",
  },
  {
    symbol: "BTC",
    src: "/logos/tokens/btc.png",
    positionClass: "top-1/2 -right-5 -translate-y-1/2",
  },
  {
    symbol: "USDT",
    src: "/logos/tokens/usdt.png",
    positionClass: "-bottom-5 left-1/2 -translate-x-1/2",
  },
  {
    symbol: "WETH",
    src: "/logos/tokens/weth.png",
    positionClass: "top-1/2 -left-5 -translate-y-1/2",
  },
] as const;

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
          1. HERO WAVE SECTION + REVOLVING QMS / TOKEN ORBIT ANIMATION
         ===================================================================== */}
      <section className="relative">
        <div className="relative overflow-hidden bg-gradient-to-b from-[#0D58F2] via-[#2773FA] to-[#5E9DFF] pb-20 pt-10 sm:pb-24 sm:pt-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(255,255,255,0.22),transparent_60%)]"
          />

          {/* Orbital Coin Ring Around Center QMS Logo */}
          <div className="relative z-10 mx-auto flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
            {/* Outer Orbital Track */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full border border-dashed border-white/35"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-5 rounded-full border border-white/20"
            />

            {/* Rotating Orbit Container (Coins stay upright via counter-rotation) */}
            <div className="animate-qms-orbit-slow absolute inset-0">
              {ORBITING_COINS.map((coin) => (
                <div
                  key={coin.symbol}
                  className={cn("absolute", coin.positionClass)}
                >
                  <div className="animate-qms-orbit-reverse flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/80 bg-white/35 p-1 shadow-xl backdrop-blur-md sm:h-13 sm:w-13">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coin.src}
                      alt={coin.symbol}
                      className="h-full w-full rounded-full object-cover"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Stationary Center QMS Focal Medallion */}
            <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-full border-[3px] border-white bg-[#6D5DF6] p-2.5 shadow-[0_18px_46px_rgba(9,14,27,0.38)] sm:h-24 sm:w-24 sm:p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/qms-logo.png"
                alt="QMS Native Coin"
                className="h-full w-full rounded-2xl object-cover"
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
        <div className="relative mx-auto -mt-4 max-w-4xl px-4 pb-14 text-center sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm">
            <QmsLogoMark className="h-4 w-4 rounded" />
            <span>{QMS_TESTNET.name}</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono font-semibold text-[#0D58F2]">
              Chain ID {QMS_TESTNET.chainId}
            </span>
          </div>

          <h1 className="mt-5 text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl lg:text-6xl">
            One Pulse.{" "}
            <span className="bg-gradient-to-r from-[#0D58F2] via-[#4F5CF5] to-[#6D5DF6] bg-clip-text text-transparent">
              Everything QMS.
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
              className="rounded-full bg-[#0F172A] px-7 font-semibold text-white hover:bg-[#1E293B]"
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
          2. LIVE TELEMETRY & CORE PRODUCT BENTO CARDS
         ===================================================================== */}
      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl space-y-6">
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

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="qms-bento-light flex flex-col justify-between rounded-3xl border border-slate-200/80 p-6">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0D58F2]/10 text-[#0D58F2]">
                  <Wallet className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
                  QMS Pay
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Send and receive native QMS with gas estimates, encrypted
                  off-chain payment memos, private invoices, and network
                  finality status.
                </p>
              </div>
              <Link
                href="/pay"
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D58F2] hover:text-[#6D5DF6]"
              >
                <span>Open QMS Pay</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="qms-bento-light flex flex-col justify-between rounded-3xl border border-slate-200/80 p-6">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#6D5DF6]/12 text-[#6D5DF6]">
                  <FlaskConical className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
                  Strategy Lab
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Review transparent lock terms, execute on-chain QMS time-lock
                  strategies via verified contracts, and track active lock
                  dates.
                </p>
              </div>
              <Link
                href="/strategy"
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D5DF6] hover:text-[#0D58F2]"
              >
                <span>Open Strategy Lab</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="qms-bento-light flex flex-col justify-between rounded-3xl border border-slate-200/80 p-6">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0F172A]/8 text-[#0F172A]">
                  <Vote className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
                  Governance &amp; Rewards
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Inspect community proposals, cast snapshot-verified votes
                  without duplicate submissions, and claim funded participation
                  rewards.
                </p>
              </div>
              <Link
                href="/governance"
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] hover:text-[#0D58F2]"
              >
                <span>Open Governance</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. DEDICATED QUANTUM + PRIVACY SECTION (Landing Showcase Only)
         ===================================================================== */}
      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="qms-bento-light mx-auto max-w-6xl overflow-hidden rounded-3xl border border-slate-200/90 p-6 sm:p-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#6D5DF6]/25 bg-[#6D5DF6]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#6D5DF6]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Quantum + Privacy</span>
              </div>

              <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                Client-side payment privacy and honest finality verification
              </h2>

              <p className="text-sm leading-relaxed text-slate-600">
                Inside the app, Quantum + Privacy stays seamlessly integrated
                directly inside <strong>QMS Pay</strong> so every transfer and
                invoice can stay confidential without leaving your payment flow.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  asChild
                  size="sm"
                  className="rounded-full bg-gradient-to-r from-[#0D58F2] to-[#6D5DF6] px-5 text-xs font-semibold text-white hover:opacity-95"
                >
                  <Link href="/pay?tab=memo">
                    <span>Open Privacy Inside QMS Pay</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
                <span className="font-mono text-xs text-slate-500">
                  Integrated in /pay tabs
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
          4. ROYAL BLUE "OUR SOLUTION" SHOWCASE (Video Centerpiece)
         ===================================================================== */}
      <section className="qms-royal-surface relative px-4 py-20 text-white sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 bg-[#090E1B]/45 p-2 shadow-lg backdrop-blur-md">
              <QmsLogoMark className="h-full w-full rounded-xl" />
            </div>

            <a
              href="#solution-showcase"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-1 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/15"
            >
              <span>Our Solution</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            <h2 className="mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
              Streamlined QMS payments, strategies, and governance for everyone.
            </h2>

            <div className="mt-8 grid w-full max-w-4xl grid-cols-1 items-center gap-6 text-left text-sm text-white/85 md:grid-cols-[1fr_auto_1fr]">
              <p className="leading-relaxed">
                QMS Pulse removes complex setup for QMS Testnet transfers,
                client-side AES-256-GCM memos, and private invoices—verifying
                settlements cleanly against Chain {QMS_TESTNET.chainId}.
              </p>

              <a
                href="#solution-showcase"
                aria-label="Scroll to interactive showcase"
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-white/15 text-white transition-transform hover:translate-y-0.5 hover:bg-white/25"
              >
                <ArrowDown className="h-5 w-5" aria-hidden="true" />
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

            <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-[#080E1E] p-6 text-center shadow-inner lg:col-span-7">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span className="font-mono text-[#36C5D9]">
                  {QMS_TESTNET.name} · #{QMS_TESTNET.chainId}
                </span>
                <span className="rounded-full border border-white/10 bg-[#101729] px-2.5 py-0.5 font-mono text-[10px] text-[#CBD5E1]">
                  {currentSolution.pill}
                </span>
              </div>

              <div className="my-8 flex flex-col items-center">
                <div className="relative flex h-28 w-28 items-center justify-center rounded-full border border-[#6D5DF6]/40 bg-[radial-gradient(circle,rgba(109,93,246,0.32)_0%,rgba(13,88,242,0.14)_60%,transparent_100%)] p-5 shadow-[0_0_50px_rgba(109,93,246,0.35)]">
                  <QmsLogoMark className="h-14 w-14 rounded-2xl shadow-lg" />
                </div>

                <h3 className="mt-6 text-xl font-bold text-[#F1F5FC]">
                  {currentSolution.stageTitle}
                </h3>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-[#94A3B8] sm:text-sm">
                  {currentSolution.stageSubtitle}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-white/[0.08] pt-4">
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
                          ? "w-6 bg-[#36C5D9]"
                          : "w-2 bg-white/25 hover:bg-white/45"
                      )}
                    />
                  ))}
                </div>

                <Link
                  href={currentSolution.href}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36C5D9] hover:text-[#A78BFA]"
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
          5. UNIFIED LIGHT BAND: BLOCK INTELLIGENCE PREVIEW + HOW IT WORKS + FAQ
         ===================================================================== */}
      <div className="bg-[#F8FAFF] text-[#0F172A]">
        {/* Block Intelligence Preview (Light Bento Style Matching Upper Page) */}
        <section className="px-4 pb-16 pt-16 sm:px-6 lg:px-8">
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
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-xs transition-colors hover:bg-slate-50/80"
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

        {/* How It Works — Compact Horizontal Pill Selector + 1 Clean Card */}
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

        {/* Frequently Asked Questions — Compact 2-Column Accordion Grid */}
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
                className="mt-2 rounded-full bg-[#090E1B] px-8 font-semibold text-white shadow-lg hover:bg-[#101729]"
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
