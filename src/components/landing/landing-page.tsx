"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Blocks,
  ExternalLink,
  FlaskConical,
  Lock,
  ShieldCheck,
  Vote,
  Wallet,
} from "lucide-react";
import { getExplorerBlockUrl, QMS_TESTNET } from "@/config/network";
import type { ExplorerBlockItem, ExplorerStats } from "@/lib/explorer";
import { formatDurationMs, formatGweiValue, formatRelativeTime } from "@/lib/format";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { QmsLogoMark } from "@/components/ui/qms-logo";
import { FaqSection } from "@/components/help/faq-section";
import { HowItWorksSection } from "@/components/help/how-it-works-section";

export function LandingPage() {
  const { head, rpcStatus, wsConnected } = useQmsPulse();
  const [stats, setStats] = useState<ExplorerStats | null>(null);
  const [recentBlocks, setRecentBlocks] = useState<ExplorerBlockItem[]>([]);
  const [loadingIntel, setLoadingIntel] = useState(true);
  const [intelUnavailable, setIntelUnavailable] = useState(false);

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

  return (
    <div className="w-full">
      {/* =====================================================================
          HERO SECTION — Focused Introduction (Deep Navy / Dark Blue-Purple)
         ===================================================================== */}
      <section className="relative px-4 pb-14 pt-16 sm:px-6 sm:pt-20 lg:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#101729] px-3.5 py-1.5 text-xs text-[#CBD5E1]">
            <QmsLogoMark className="h-4 w-4 rounded" />
            <span>{QMS_TESTNET.name}</span>
            <span className="text-[#64748B]">·</span>
            <span className="font-mono text-[#36C5D9]">
              Chain ID {QMS_TESTNET.chainId}
            </span>
          </div>

          <h1 className="mt-6 text-4xl font-bold tracking-tight text-[#F1F5FC] sm:text-5xl lg:text-6xl">
            One Pulse.{" "}
            <span className="bg-gradient-to-r from-[#36C5D9] via-[#60A5FA] to-[#A78BFA] bg-clip-text text-transparent">
              Everything QMS.
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#94A3B8] sm:text-lg">
            Pay, build strategies, participate in governance, and explore the QMS
            network — all in one place.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button
              asChild
              size="lg"
              className="rounded-full bg-gradient-to-r from-[#0E57EB] to-[#8665F7] px-7 font-semibold text-white shadow-md hover:opacity-95"
            >
              <Link href="/dashboard">
                <span>Launch App</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>

            <Button
              asChild
              size="lg"
              variant="outline"
              className="rounded-full border-white/15 bg-[#101729] px-7 font-semibold text-[#F1F5FC] hover:border-[#36C5D9]/45 hover:bg-[#151F35]"
            >
              <Link href="/intelligence">
                <Blocks className="h-4 w-4 text-[#36C5D9]" aria-hidden="true" />
                <span>Explore Network</span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          LIVE QMS NETWORK STATISTICS (Real Network Data Only)
         ===================================================================== */}
      <section className="px-4 pb-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
            <span className="font-medium uppercase tracking-wider text-[#CBD5E1]">
              Live QMS Testnet Telemetry
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono">
              <span
                className={`h-2 w-2 rounded-full ${
                  rpcStatus === "connected"
                    ? "bg-emerald-400"
                    : rpcStatus === "offline"
                      ? "bg-red-400"
                      : "bg-[#36C5D9]"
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
            <div className="qms-glass rounded-2xl border border-white/[0.08] p-5">
              <p className="text-xs font-medium text-[#94A3B8]">
                Latest Block Height
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#F1F5FC]">
                <AnimatedNumber
                  value={latestBlockNum}
                  prefix="#"
                  fallback={loadingIntel ? "Loading…" : "Unavailable"}
                />
              </p>
            </div>

            <div className="qms-glass rounded-2xl border border-white/[0.08] p-5">
              <p className="text-xs font-medium text-[#94A3B8]">
                Finalized Block
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#36C5D9]">
                <AnimatedNumber
                  value={finalizedNum}
                  prefix="#"
                  fallback={loadingIntel ? "Loading…" : "Unavailable"}
                />
              </p>
            </div>

            <div className="qms-glass rounded-2xl border border-white/[0.08] p-5">
              <p className="text-xs font-medium text-[#94A3B8]">
                Average Block Time
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#F1F5FC]">
                {stats?.averageBlockTimeMs
                  ? formatDurationMs(stats.averageBlockTimeMs)
                  : gasLabel
                    ? `Gas ${gasLabel}`
                    : loadingIntel
                      ? "Loading…"
                      : "Unavailable"}
              </p>
            </div>

            <div className="qms-glass rounded-2xl border border-white/[0.08] p-5">
              <p className="text-xs font-medium text-[#94A3B8]">
                Transactions Today
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#A78BFA]">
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
          FOCUSED PRODUCT INTRODUCTIONS (Pay · Strategy · Governance)
         ===================================================================== */}
      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-5 md:grid-cols-3">
          {/* QMS Pay */}
          <div className="qms-glass flex flex-col justify-between rounded-2xl border border-white/[0.08] p-6">
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#36C5D9]/30 bg-[#36C5D9]/15 text-[#36C5D9]">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-[#F1F5FC]">
                QMS Pay
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                Send and receive native QMS with gas estimates, encrypted
                off-chain payment memos, private invoices, and network finality
                status.
              </p>
              <div className="mt-3 flex items-center gap-1.5 text-xs text-[#CBD5E1]">
                <Lock className="h-3.5 w-3.5 text-[#36C5D9]" aria-hidden="true" />
                <span>Client-side AES-256-GCM privacy</span>
              </div>
            </div>
            <Link
              href="/pay"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#36C5D9] hover:text-[#A78BFA]"
            >
              <span>Open QMS Pay</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Strategy Lab */}
          <div className="qms-glass flex flex-col justify-between rounded-2xl border border-white/[0.08] p-6">
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#0E57EB]/40 bg-[#0E57EB]/20 text-[#60A5FA]">
                <FlaskConical className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-[#F1F5FC]">
                Strategy Lab
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                Review transparent lock terms, execute on-chain QMS time-lock
                strategies via verified contracts, and track active lock dates.
              </p>
            </div>
            <Link
              href="/strategy"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#60A5FA] hover:text-[#A78BFA]"
            >
              <span>Open Strategy Lab</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Governance & Rewards */}
          <div className="qms-glass flex flex-col justify-between rounded-2xl border border-white/[0.08] p-6">
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#8665F7]/35 bg-[#8665F7]/15 text-[#A78BFA]">
                <Vote className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-[#F1F5FC]">
                Governance &amp; Rewards
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                Inspect community proposals, cast snapshot-verified votes
                without duplicate submissions, and claim funded participation
                rewards.
              </p>
            </div>
            <Link
              href="/governance"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#A78BFA] hover:text-[#36C5D9]"
            >
              <span>Open Governance</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SMALL BLOCK INTELLIGENCE PREVIEW
         ===================================================================== */}
      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="qms-glass mx-auto max-w-6xl rounded-2xl border border-white/[0.08] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-[#F1F5FC]">
                <ShieldCheck
                  className="h-5 w-5 text-[#36C5D9]"
                  aria-hidden="true"
                />
                <span>Block Intelligence Preview</span>
              </h2>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Recent verified blocks streamed directly from {QMS_TESTNET.name}.
              </p>
            </div>
            <Link
              href="/intelligence"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36C5D9] hover:text-[#A78BFA]"
            >
              <span>Open Full Explorer</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4">
            {loadingIntel ? (
              <p className="py-4 text-xs text-[#94A3B8]">
                Fetching latest QMS Testnet blocks…
              </p>
            ) : intelUnavailable || recentBlocks.length === 0 ? (
              <p className="py-4 text-xs text-[#94A3B8]">
                Live block preview temporarily unavailable from QMS Scan API.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#090E1B]/65">
                {recentBlocks.map((block) => (
                  <div
                    key={block.hash || block.height}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <a
                        href={getExplorerBlockUrl(block.height)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono font-semibold text-[#36C5D9] hover:underline"
                      >
                        <span>#{block.height.toLocaleString("en-US")}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      <span className="text-[#94A3B8]">
                        {formatRelativeTime(block.timestamp)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[#F1F5FC]">
                        {block.transactionsCount} txs
                      </span>
                      <Badge
                        variant={
                          block.finality === "finalized" ? "success" : "outline"
                        }
                        className="text-[10px]"
                      >
                        {block.finality}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =====================================================================
          HOW IT WORKS GUIDE (Collapsible Step-by-Step Guide)
         ===================================================================== */}
      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <HowItWorksSection
            id="how-it-works"
            defaultOpenId="pay"
            showFeatureFaqs
          />
        </div>
      </section>

      {/* =====================================================================
          FREQUENTLY ASKED QUESTIONS (Accordion)
         ===================================================================== */}
      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <FaqSection id="faq" showCategoryFilter />
        </div>
      </section>

      {/* =====================================================================
          FINAL LAUNCH APP CTA
         ===================================================================== */}
      <section className="px-4 pb-20 sm:px-6 lg:px-8">
        <div className="qms-gradient-border mx-auto max-w-4xl rounded-3xl bg-gradient-to-br from-[#101729] via-[#151F35] to-[#1A1B3B] px-6 py-12 text-center shadow-xl">
          <div className="mx-auto flex max-w-lg flex-col items-center space-y-4">
            <QmsLogoMark className="h-12 w-12" />
            <h2 className="text-2xl font-bold tracking-tight text-[#F1F5FC] sm:text-3xl">
              Ready to enter QMS Pulse?
            </h2>
            <p className="text-sm text-[#94A3B8]">
              Connect your EVM wallet on {QMS_TESTNET.name} to access private
              payments, lock strategies, governance, and live network telemetry.
            </p>
            <Button
              asChild
              size="lg"
              className="mt-2 rounded-full bg-gradient-to-r from-[#0E57EB] to-[#8665F7] px-7 font-semibold text-white shadow-md hover:opacity-95"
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
  );
}
