"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  Blocks,
  ChevronRight,
  Droplets,
  Link2,
  QrCode,
  Send,
  ShieldCheck,
  Users,
  Zap,
} from "lucide-react";
import { QMS_ECOSYSTEM_ASSETS, SUPPORTED_WALLETS } from "@/config/logos";
import { QMS_TESTNET } from "@/config/network";
import type { ExplorerStats } from "@/lib/explorer";
import { formatDurationMs, formatGweiValue } from "@/lib/format";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import { QmsLogoMark } from "@/components/ui/qms-logo";
import { WalletControls } from "@/components/wallet/wallet-controls";
import { cn } from "@/lib/utils";

const SHOWCASE_TABS = [
  {
    id: "payments",
    title: "QMS Payments",
    bullets: [
      "Native QMS Transfers: send QMS directly from MetaMask, Rabby, or any EVM wallet with balance and gas previews.",
      "On-Chain Verification: every transfer is verified against live QMS Testnet receipts before recording.",
      "Zero Intermediaries: direct wallet-to-wallet settlement on Chain ID 19480.",
    ],
    ctaHref: "/pay?tab=send",
    ctaLabel: "Open Send QMS",
  },
  {
    id: "links",
    title: "Payment Links & QR",
    bullets: [
      "Shareable Requests: create unique payment links with requested amount and description.",
      "Dynamic QR Codes: instant scan-to-pay QR URIs pre-filling recipient and amount.",
      "Duplicate Protection: transaction hashes are verified and locked against double processing.",
    ],
    ctaHref: "/pay?tab=links",
    ctaLabel: "Create Payment Link",
  },
  {
    id: "splits",
    title: "Group Split & Intelligence",
    bullets: [
      "Equal & Custom Splits: exact wei-conserving group bill sharing backed by Foundry-tested Solidity.",
      "Live Block Telemetry: real-time WebSocket head stream, block rewards, difficulty, and finality analytics.",
      "Persistent Ledger: wallet-signed sessions keep your activity across refreshes and devices.",
    ],
    ctaHref: "/pay?tab=split",
    ctaLabel: "Open Group Split",
  },
] as const;

export function LandingPage() {
  const router = useRouter();
  const { head, wsConnected } = useQmsPulse();
  const [stats, setStats] = useState<ExplorerStats | null>(null);
  const [lookupInput, setLookupInput] = useState("");
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [pauseAutoCycle, setPauseAutoCycle] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadStats() {
      try {
        const res = await fetch("/api/network/intelligence", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          explorerStats?: ExplorerStats | null;
        };
        if (active) setStats(json.explorerStats ?? null);
      } catch {
        // Leave unavailable if offline
      }
    }
    void loadStats();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (pauseAutoCycle) return;
    const timer = setInterval(() => {
      setActiveTabIdx((prev) => (prev + 1) % SHOWCASE_TABS.length);
    }, 5_000);
    return () => clearInterval(timer);
  }, [pauseAutoCycle]);

  function handleHeroSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = lookupInput.trim();
    if (trimmed) {
      router.push(`/activity?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/dashboard");
    }
  }

  const latestBlockNum = head ? Number(head.latestBlockNumber) : null;
  const finalizedBlockNum =
    head?.finalizedBlockNumber !== null &&
    head?.finalizedBlockNumber !== undefined
      ? Number(head.finalizedBlockNumber)
      : stats?.finalizedBlockNumber ?? null;
  const gasLabel = head ? formatGweiValue(head.gasPriceWei) : "—";
  const activeTab = SHOWCASE_TABS[activeTabIdx] ?? SHOWCASE_TABS[0];

  return (
    <div className="w-full overflow-x-hidden">
      {/* =====================================================================
          BAND 1: COBALT SKY HERO + SWEEPING WHITE WAVE + FLOATING COINS
         ===================================================================== */}
      <section className="relative bg-gradient-to-b from-[#0E57EB] via-[#3A84FA] to-[#B7D7FF] pt-10 text-center">
        {/* Subtle sky bloom */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.28),transparent_58%)]"
        />

        {/* Floating Token Coins Arcing Above Wave (QMS prominently center!) */}
        <div className="relative z-10 mx-auto max-w-5xl px-4 pt-4 sm:pt-8">
          <div className="mx-auto flex max-w-3xl items-center justify-center gap-3 sm:gap-7">
            {/* USDC Left */}
            <div
              className="animate-qms-float hidden h-16 w-16 items-center justify-center rounded-full border-2 border-white/60 bg-white/25 p-2 shadow-xl backdrop-blur-md sm:flex"
              style={{ animationDelay: "0.2s" }}
              title="USDC (EVM Standard)"
            >
              <Image
                src="/logos/tokens/usdc.png"
                alt="USDC"
                width={44}
                height={44}
                className="h-11 w-11 rounded-full object-cover"
              />
            </div>

            {/* BTC Mid-Left */}
            <div
              className="animate-qms-float flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/65 bg-white/30 p-2 shadow-xl backdrop-blur-md sm:h-20 sm:w-20"
              style={{ animationDelay: "0.8s" }}
              title="BTC (Ecosystem Reference)"
            >
              <Image
                src="/logos/tokens/btc.png"
                alt="BTC"
                width={52}
                height={52}
                className="h-11 w-11 rounded-full object-cover sm:h-14 sm:w-14"
              />
            </div>

            {/* QMS CENTERPIECE (Largest & Most Prominent) */}
            <div
              className="animate-qms-float relative flex h-24 w-24 flex-col items-center justify-center rounded-full border-[3px] border-white bg-gradient-to-br from-[#0F2460] via-[#0E57EB] to-[#6D28D9] p-2.5 shadow-[0_20px_50px_-10px_rgba(14,87,235,0.45)] sm:h-28 sm:w-28"
              title="QMS Native Currency — Primary"
            >
              <QmsLogoMark
                transparent
                className="h-12 w-12 sm:h-14 sm:w-14"
              />
              <span className="mt-0.5 font-mono text-[10px] font-bold tracking-wider text-cyan-200">
                QMS
              </span>
            </div>

            {/* USDT Mid-Right */}
            <div
              className="animate-qms-float flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/65 bg-white/30 p-2 shadow-xl backdrop-blur-md sm:h-20 sm:w-20"
              style={{ animationDelay: "1.2s" }}
              title="USDT (EVM Standard)"
            >
              <Image
                src="/logos/tokens/usdt.png"
                alt="USDT"
                width={52}
                height={52}
                className="h-11 w-11 rounded-full object-cover sm:h-14 sm:w-14"
              />
            </div>

            {/* WETH Right */}
            <div
              className="animate-qms-float hidden h-16 w-16 items-center justify-center rounded-full border-2 border-white/60 bg-white/25 p-2 shadow-xl backdrop-blur-md sm:flex"
              style={{ animationDelay: "1.6s" }}
              title="WETH (EVM Standard)"
            >
              <Image
                src="/logos/tokens/weth.png"
                alt="WETH"
                width={44}
                height={44}
                className="h-11 w-11 rounded-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Sweeping White Silk Wave Transition */}
        <div className="relative -mt-4 w-full overflow-hidden leading-none sm:-mt-6">
          <svg
            viewBox="0 0 1440 160"
            preserveAspectRatio="none"
            className="h-20 w-full sm:h-28 lg:h-36"
            aria-hidden="true"
          >
            <path
              d="M0,48 C260,145 580,10 920,65 C1150,102 1320,85 1440,38 L1440,160 L0,160 Z"
              fill="#FFFFFF"
              fillOpacity="0.45"
            />
            <path
              d="M0,88 C320,160 660,32 1040,92 C1230,122 1360,105 1440,72 L1440,160 L0,160 Z"
              fill="#F8FAFC"
            />
          </svg>
        </div>

        {/* Hero Headline & Action Pill on Clean White Surface */}
        <div className="bg-[#F8FAFC] px-4 pb-16 pt-2 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl space-y-6">
            <h1 className="text-4xl font-bold tracking-tight text-[#0B1120] sm:text-5xl lg:text-[56px] lg:leading-[1.08]">
              The future of{" "}
              <span className="bg-gradient-to-r from-[#0E57EB] to-[#7C3AED] bg-clip-text text-transparent">
                QMS payments
              </span>{" "}
              is here
            </h1>

            <p className="mx-auto max-w-xl text-sm leading-relaxed text-[#475569] sm:text-base">
              Send native QMS, generate QR payment links, split group bills, and
              track real-time WebSocket block intelligence on{" "}
              <span className="font-semibold text-[#0B1120]">
                {QMS_TESTNET.name}
              </span>
              .
            </p>

            {/* Video-Style Centered Pill Action Bar */}
            <form
              onSubmit={handleHeroSubmit}
              className="mx-auto flex max-w-md items-center gap-2 rounded-full border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.18)]"
            >
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="Paste 0x address / tx or launch…"
                aria-label="Inspect address or transaction hash"
                className="min-w-0 flex-1 bg-transparent px-3.5 text-xs text-[#0B1120] placeholder:text-slate-400 focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0B1120] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
              >
                <span>{lookupInput.trim() ? "Inspect" : "Launch App"}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>

            {/* Live Network Telemetry Strip (Real QMS Data Only) */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs text-[#475569]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-[11px] font-medium text-[#0B1120]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    wsConnected ? "bg-emerald-500" : "bg-[#0E57EB]"
                  }`}
                />
                <span>
                  Block{" "}
                  <AnimatedNumber
                    value={latestBlockNum}
                    prefix="#"
                    fallback="Syncing…"
                  />
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-[11px]">
                Chain ID {QMS_TESTNET.chainId}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-[11px]">
                {stats?.averageBlockTimeMs
                  ? `Block Time ${formatDurationMs(stats.averageBlockTimeMs)}`
                  : `Gas ${gasLabel}`}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BAND 2: LIGHT BENTO GRID — "Next-gen QMS payments" (00:02 - 00:05)
         ===================================================================== */}
      <section className="bg-[#F8FAFC] px-4 pb-20 pt-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl space-y-10">
          <div className="space-y-3 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-medium text-[#475569] shadow-xs">
              <span>Welcome to QMS Pulse</span>
              <QmsLogoMark className="h-4 w-4 rounded-full" />
            </div>

            <h2 className="text-3xl font-bold tracking-tight text-[#0B1120] sm:text-4xl">
              Next-gen QMS payments
            </h2>
            <p className="mx-auto max-w-xl text-sm text-[#475569]">
              Built to empower QMS Testnet participants with everyday onchain
              payments, group splits, and live network intelligence.
            </p>
          </div>

          {/* 4-Card Asymmetric Bento Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Card 1: Overlapping Circles ("Evolving beyond traditional payments") */}
            <div className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-7 shadow-sm lg:col-span-7">
              <div className="flex items-center justify-center py-6">
                <div className="flex items-center -space-x-3">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white shadow-lg">
                    <Send className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <div className="z-10 flex h-24 w-24 items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-[#0E57EB] via-[#2563EB] to-[#7C3AED] shadow-xl">
                    <QmsLogoMark transparent className="h-12 w-12" />
                  </div>
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#36C5D9] to-[#0E57EB] text-white shadow-lg">
                    <ShieldCheck className="h-7 w-7" aria-hidden="true" />
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <h3 className="text-xl font-bold text-[#0B1120]">
                  Evolving beyond traditional systems
                </h3>
                <p className="text-sm leading-relaxed text-[#475569]">
                  Replace fragmented payment tools and manual bill tracking with
                  direct native QMS transfers, QR requests, and verified Group
                  Split smart contracts.
                </p>
              </div>
            </div>

            {/* Card 2: Floating Wallet Logos ("Works With Leading Wallets") */}
            <div
              id="works-with"
              className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-7 shadow-sm lg:col-span-5"
            >
              <div className="space-y-2">
                <span className="inline-block rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0E57EB]">
                  Works With
                </span>
                <h3 className="text-lg font-bold text-[#0B1120]">
                  Connect your preferred EVM wallet on QMS Testnet.
                </h3>
              </div>

              <div className="my-5 grid grid-cols-4 gap-2.5">
                {SUPPORTED_WALLETS.map((wallet, idx) => (
                  <a
                    key={wallet.id}
                    href={wallet.installUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={wallet.name}
                    className="animate-qms-float-tilt flex flex-col items-center gap-1 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-2.5 text-center shadow-xs transition-transform hover:scale-105 hover:border-[#0E57EB]/40"
                    style={{ animationDelay: `${idx * 0.22}s` }}
                  >
                    <Image
                      src={wallet.logo}
                      alt={wallet.name}
                      width={32}
                      height={32}
                      className="h-8 w-8 rounded-lg object-cover"
                    />
                    <span className="w-full truncate text-[10px] font-medium text-[#334155]">
                      {wallet.name.replace(" Wallet", "")}
                    </span>
                  </a>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                {QMS_ECOSYSTEM_ASSETS.map((asset) => (
                  <span
                    key={asset.symbol}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold",
                      asset.isPrimary
                        ? "bg-[#0E57EB] text-white"
                        : "border border-slate-200 bg-slate-50 text-[#334155]"
                    )}
                  >
                    <Image
                      src={asset.logo}
                      alt={asset.name}
                      width={14}
                      height={14}
                      className="h-3.5 w-3.5 rounded-full object-cover"
                    />
                    <span>{asset.symbol}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Card 3: Bottom Left CTA Card */}
            <div className="flex flex-col justify-between gap-6 rounded-3xl border border-slate-200/90 bg-white p-7 shadow-sm lg:col-span-5">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0E57EB]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0E57EB]" />
                  <span>Chain {QMS_TESTNET.chainId} · Ready</span>
                </span>
                <h3 className="text-xl font-bold tracking-tight text-[#0B1120]">
                  Start transacting on QMS in seconds
                </h3>
                <p className="text-sm leading-relaxed text-[#475569]">
                  Connect your wallet to send native{" "}
                  <strong className="font-semibold text-[#0B1120]">QMS</strong>,
                  generate QR payment links, and settle Group Splits onchain.
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-[#334155]">
                    Native QMS Gas
                  </span>
                  <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-[#334155]">
                    QR &amp; Split Links
                  </span>
                  <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-[#334155]">
                    Receipt Verified
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                <Button
                  asChild
                  size="lg"
                  className="rounded-full bg-[#0B5FFF] px-6 font-semibold text-white shadow-md hover:bg-[#094ED4]"
                >
                  <Link href="/dashboard">
                    <span>Open Workspace</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>

                <WalletControls />
              </div>
            </div>

            {/* Card 4: Live Network Architecture ("Built for QMS Testnet") */}
            <div className="flex flex-col justify-between gap-6 rounded-3xl border border-slate-200/90 bg-white p-7 shadow-sm lg:col-span-7">
              <div className="relative overflow-hidden rounded-2xl border border-blue-400/30 bg-gradient-to-r from-[#0E57EB] via-[#1D4ED8] to-[#7C3AED] p-5 text-white shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/25 bg-white/15 shadow-sm backdrop-blur-sm">
                      <QmsLogoMark transparent className="h-9 w-9" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {QMS_TESTNET.name}
                      </p>
                      <p className="font-mono text-[11px] text-blue-100">
                        rpc.testnet.qms.finance · EVM
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 font-mono text-[11px] text-white">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          wsConnected ? "bg-emerald-300" : "bg-cyan-200"
                        }`}
                      />
                      <span>{wsConnected ? "WS Live" : "HTTPS RPC"}</span>
                    </span>
                    <span className="rounded-full bg-white px-3 py-1 font-mono text-[11px] font-semibold text-[#0E57EB] shadow-xs">
                      {finalizedBlockNum !== null
                        ? `Finalized #${finalizedBlockNum.toLocaleString("en-US")}`
                        : latestBlockNum !== null
                          ? `Block #${latestBlockNum.toLocaleString("en-US")}`
                          : "Live Telemetry"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xl font-bold text-[#0B1120]">
                  Built for QMS Testnet
                </h3>
                <p className="text-sm leading-relaxed text-[#475569]">
                  Real-time WebSocket block streaming, on-chain transaction
                  receipt verification, and wallet-authenticated Supabase/local
                  persistence.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BAND 3: ELECTRIC COBALT BLUE SOLUTION SECTION WITH SMOOTH SKY WAVE
         ===================================================================== */}
      <section className="relative bg-gradient-to-b from-[#B7D7FF] via-[#1C6DF7] to-[#0446D6] pb-20 text-white">
        {/* Top White-to-Sky Silk Wave Transition (mirrors Band 1 hero shade!) */}
        <div className="relative w-full overflow-hidden bg-[#F8FAFC] leading-none">
          <svg
            viewBox="0 0 1440 160"
            preserveAspectRatio="none"
            className="h-20 w-full sm:h-28 lg:h-36"
            aria-hidden="true"
          >
            <path
              d="M0,48 C320,130 620,18 980,76 C1190,110 1340,92 1440,52 L1440,160 L0,160 Z"
              fill="#7BB4FF"
              fillOpacity="0.45"
            />
            <path
              d="M0,86 C360,152 700,32 1080,92 C1260,120 1370,104 1440,74 L1440,160 L0,160 Z"
              fill="#428BFA"
            />
          </svg>
        </div>

        <div className="relative bg-gradient-to-b from-[#428BFA] via-[#0B5BFF] to-[#0446D6] px-4 pt-12 sm:px-6 lg:px-8">
          {/* Luminous radial glow matching top hero section */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(circle_at_50%_18%,rgba(255,255,255,0.22),transparent_62%)]"
          />

          <div className="relative z-10 mx-auto max-w-5xl space-y-12 text-center">
            <div className="flex flex-col items-center gap-4">
              <QmsLogoMark className="animate-qms-float h-12 w-12 shadow-xl" />

              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25"
              >
                <span>Our Solution</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <h2 className="mx-auto max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-[42px] lg:leading-[1.14]">
              Our Solution streamlines QMS transactions, ensuring effortless
              adoption for everyone.
            </h2>

            <div className="grid grid-cols-1 items-center gap-8 text-left md:grid-cols-[1fr_auto_1fr]">
              <p className="text-sm leading-relaxed text-blue-100">
                QMS Pulse eliminates complex setup for QMS Testnet payments,
                payment requests, and multi-party Group Splits—while verifying
                every transaction receipt directly onchain.
              </p>

              <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-white/35 bg-white/15 shadow-[0_18px_40px_-8px_rgba(0,0,0,0.28)] backdrop-blur-md">
                <ArrowDown className="h-8 w-8 text-white" aria-hidden="true" />
              </div>

              <p className="text-sm leading-relaxed text-blue-100 md:text-right">
                Built for everyday testnet participants, developers, and node
                operators tracking live blocks, reward distribution, and finality
                lag in real time.
              </p>
            </div>
          </div>

          {/* ===================================================================
              BAND 4: INTERACTIVE 3-TAB SHOWCASE ON COBALT BLUE (WHITE STAGE)
             =================================================================== */}
          <div
            id="features"
            onMouseEnter={() => setPauseAutoCycle(true)}
            onMouseLeave={() => setPauseAutoCycle(false)}
            className="relative z-10 mx-auto mt-20 max-w-6xl rounded-3xl border border-white/25 bg-white/10 p-6 backdrop-blur-md sm:p-8"
          >
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[1fr_1.05fr]">
              {/* Left: Selectable Feature Accordions */}
              <div className="space-y-4">
                {SHOWCASE_TABS.map((tab, idx) => {
                  const isActive = idx === activeTabIdx;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTabIdx(idx);
                        setPauseAutoCycle(true);
                      }}
                      className={cn(
                        "w-full rounded-2xl border p-5 text-left transition-all duration-200",
                        isActive
                          ? "border-white/45 bg-white/20 shadow-lg"
                          : "border-white/15 bg-white/[0.06] opacity-80 hover:opacity-100"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-white">
                            {idx === 0 ? (
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : idx === 1 ? (
                              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </span>
                          <span className="text-base font-semibold text-white">
                            {tab.title}
                          </span>
                        </div>
                        <ChevronRight
                          className={cn(
                            "h-4 w-4 text-white/85 transition-transform",
                            isActive ? "rotate-90" : ""
                          )}
                          aria-hidden="true"
                        />
                      </div>

                      {isActive ? (
                        <ul className="mt-3 space-y-1.5 pl-1 text-xs leading-relaxed text-blue-50">
                          {tab.bullets.map((b) => (
                            <li key={b} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-200" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {/* Right: Clean White + Electric Blue Stage (Matches Website Theme!) */}
              <div className="flex flex-col items-center justify-between rounded-2xl border border-white/80 bg-white p-6 text-[#0B1120] shadow-[0_24px_60px_-15px_rgba(3,27,94,0.38)] sm:min-h-[380px]">
                <div className="flex w-full items-center justify-between text-[11px]">
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 font-mono font-semibold text-[#0E57EB]">
                    {QMS_TESTNET.name} · #{QMS_TESTNET.chainId}
                  </span>
                  <span className="font-mono font-medium text-[#475569]">
                    {latestBlockNum !== null
                      ? `Block #${latestBlockNum.toLocaleString("en-US")}`
                      : "Syncing…"}
                  </span>
                </div>

                {/* Dynamic Visual Stage per Active Tab */}
                {activeTabIdx === 0 ? (
                  <div className="relative my-8 flex h-56 w-56 items-center justify-center">
                    <div className="absolute inset-0 rounded-full border border-blue-200/80 bg-blue-50/70" />
                    <div className="absolute inset-6 rounded-full border border-indigo-200 bg-indigo-50/80" />
                    <div className="animate-qms-float relative flex h-24 w-24 flex-col items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-[#0E57EB] via-[#2563EB] to-[#7C3AED] shadow-[0_18px_40px_-8px_rgba(14,87,235,0.55)]">
                      <QmsLogoMark transparent className="h-14 w-14" />
                    </div>
                  </div>
                ) : activeTabIdx === 1 ? (
                  <div className="my-8 flex w-full max-w-xs flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/90 p-6 text-center shadow-sm">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#0E57EB] to-[#7C3AED] text-white shadow-md">
                      <Zap className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-base font-bold text-[#0B1120]">
                        QMS Links &amp; QR
                      </p>
                      <p className="text-xs text-[#475569]">
                        Empowering effortless onchain QMS requests with receipt
                        verification.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-mono text-[11px] font-semibold text-[#0E57EB]">
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Duplicate-Proof Settlement</span>
                    </div>
                  </div>
                ) : (
                  <div className="my-8 flex w-full max-w-xs flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/90 p-6 text-center shadow-sm">
                    <div className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
                      <span className="text-[#475569]">Finalized Block</span>
                      <span className="font-mono font-semibold text-emerald-600">
                        {finalizedBlockNum !== null
                          ? `#${finalizedBlockNum.toLocaleString("en-US")}`
                          : "—"}
                      </span>
                    </div>
                    <div className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
                      <span className="text-[#475569]">Group Split Contract</span>
                      <span className="font-mono font-semibold text-[#7C3AED]">
                        Foundry Verified
                      </span>
                    </div>
                    <Link
                      href="/intelligence"
                      className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0E57EB] to-[#7C3AED] px-5 py-2 text-xs font-semibold text-white shadow-md transition-opacity hover:opacity-95"
                    >
                      <Blocks className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Explore Intelligence</span>
                    </Link>
                  </div>
                )}

                {/* Bottom CTA + 3 Progress Bars */}
                <div className="flex w-full flex-col items-center gap-3">
                  <Link
                    href={activeTab.ctaHref}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E57EB] hover:underline"
                  >
                    <span>{activeTab.ctaLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>

                  <div className="flex items-center gap-2">
                    {SHOWCASE_TABS.map((t, idx) => (
                      <button
                        key={t.id}
                        type="button"
                        aria-label={`Show ${t.title}`}
                        onClick={() => {
                          setActiveTabIdx(idx);
                          setPauseAutoCycle(true);
                        }}
                        className={cn(
                          "h-1.5 rounded-full transition-all",
                          idx === activeTabIdx
                            ? "w-10 bg-[#0E57EB]"
                            : "w-6 bg-slate-200 hover:bg-slate-300"
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ===================================================================
              BAND 5: UNLOCK CTA ON ELECTRIC BLUE
             =================================================================== */}
          <div className="relative z-10 mx-auto mt-20 max-w-4xl rounded-3xl border border-white/25 bg-white/10 px-6 py-14 text-center backdrop-blur-md sm:px-10">
            {/* Flanked Floating Token Badges */}
            <div
              aria-hidden="true"
              className="animate-qms-float-tilt absolute -left-3 bottom-6 hidden h-16 w-16 items-center justify-center rounded-2xl border border-white/30 bg-white/20 p-2 shadow-xl backdrop-blur-md md:flex"
            >
              <Image
                src="/logos/tokens/usdc.png"
                alt=""
                width={40}
                height={40}
                className="h-10 w-10 rounded-full object-cover"
              />
            </div>
            <div
              aria-hidden="true"
              className="animate-qms-float-tilt absolute -right-3 bottom-6 hidden h-16 w-16 items-center justify-center rounded-2xl border border-white/30 bg-white/20 p-2 shadow-xl backdrop-blur-md md:flex"
              style={{ animationDelay: "1s" }}
            >
              <Image
                src="/logos/tokens/weth.png"
                alt=""
                width={40}
                height={40}
                className="h-10 w-10 rounded-full object-cover"
              />
            </div>

            <div className="mx-auto flex max-w-xl flex-col items-center space-y-5">
              <QmsLogoMark className="h-14 w-14 shadow-xl" />

              <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Unlock the future of QMS payments
              </h2>

              <p className="text-sm text-blue-100">
                Launch the QMS Pulse workspace to send QMS, split bills onchain,
                and monitor Chain {QMS_TESTNET.chainId} telemetry.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Button
                  asChild
                  size="lg"
                  className="rounded-full bg-white px-6 font-semibold text-[#0E57EB] shadow-lg hover:bg-blue-50"
                >
                  <Link href="/dashboard">
                    <span>Launch Workspace</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>

                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="rounded-full border-white/40 bg-white/15 text-white hover:bg-white/25 hover:text-white"
                >
                  <a
                    href={QMS_TESTNET.faucetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Droplets className="h-4 w-4" aria-hidden="true" />
                    <span>Get Test QMS</span>
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
