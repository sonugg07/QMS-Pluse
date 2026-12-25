"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Blocks,
  CheckCircle2,
  Droplets,
  Layers,
  Link2,
  QrCode,
  Send,
  ShieldCheck,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { QMS_TESTNET } from "@/config/network";
import type { ExplorerStats } from "@/lib/explorer";
import { formatDurationMs, formatGweiValue } from "@/lib/format";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HeroOrbital } from "@/components/landing/hero-orbital";
import { NodeMeshVisual } from "@/components/landing/node-mesh-visual";
import { WorksWithSection } from "@/components/landing/works-with-section";
import { FaqSection } from "@/components/landing/faq-section";

export function LandingPage() {
  const { head, wsConnected } = useQmsPulse();
  const [stats, setStats] = useState<ExplorerStats | null>(null);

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
        if (active) {
          setStats(json.explorerStats ?? null);
        }
      } catch {
        // Leave unavailable if offline
      }
    }
    void loadStats();
    return () => {
      active = false;
    };
  }, []);

  const latestBlockNum = head ? Number(head.latestBlockNumber) : null;
  const finalizedBlockNum =
    head?.finalizedBlockNumber !== null && head?.finalizedBlockNumber !== undefined
      ? Number(head.finalizedBlockNumber)
      : stats?.finalizedBlockNumber ?? null;

  const gasLabel = head ? formatGweiValue(head.gasPriceWei) : "—";

  return (
    <div className="space-y-24 pb-8 pt-6 sm:pt-10">
      {/* 1. HERO SECTION */}
      <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-[#101729]/85 px-3.5 py-1.5 text-[11px] font-medium tracking-wide text-[#CBD5E1]">
            <span
              className={`h-2 w-2 rounded-full ${
                wsConnected ? "bg-emerald-400" : "bg-[#36C5D9]"
              }`}
            />
            <span>BUILT FOR {QMS_TESTNET.name.toUpperCase()} · CHAIN {QMS_TESTNET.chainId}</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-4xl font-bold tracking-tight text-[#F1F5FC] sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              One Pulse.{" "}
              <span className="block">
                Everything{" "}
                <span className="bg-gradient-to-r from-[#36C5D9] via-[#8665F7] to-[#A78BFA] bg-clip-text text-transparent">
                  QMS.
                </span>
              </span>
            </h1>

            <p className="bg-gradient-to-r from-[#36C5D9] to-[#A78BFA] bg-clip-text text-lg font-semibold text-transparent sm:text-xl">
              Pay. Split. Track. Analyze.
            </p>

            <p className="max-w-xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
              A unified Web3 application for everyday native QMS payments,
              shareable QR requests, on-chain Group Splits, and real-time
              WebSocket block intelligence on {QMS_TESTNET.name}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              asChild
              size="lg"
              className="bg-gradient-to-r from-[#36C5D9] via-[#6D6AF4] to-[#8665F7] px-6 font-semibold text-[#F1F5FC] shadow-[0_0_28px_-6px_rgba(134,101,247,0.75)] transition-opacity hover:opacity-95"
            >
              <Link href="/dashboard">
                <span>Launch App</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>

            <Button
              asChild
              variant="secondary"
              size="lg"
              className="border border-white/10 bg-[#101729]/90 px-6 hover:border-[#36C5D9]/40"
            >
              <Link href="/intelligence">
                <Blocks className="h-4 w-4 text-[#36C5D9]" aria-hidden="true" />
                <span>Explore Analytics</span>
              </Link>
            </Button>
          </div>

          {/* Live Hero Metrics Strip (strictly verified live data) */}
          <div className="grid max-w-lg grid-cols-3 gap-4 border-t border-white/[0.08] pt-6">
            <div>
              <p className="font-mono text-lg font-bold text-[#36C5D9] sm:text-xl">
                {stats?.averageBlockTimeMs
                  ? formatDurationMs(stats.averageBlockTimeMs)
                  : "—"}
              </p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
                Avg Block Time
              </p>
            </div>

            <div>
              <p className="font-mono text-lg font-bold text-[#A78BFA] sm:text-xl">
                {latestBlockNum !== null
                  ? `#${latestBlockNum.toLocaleString("en-US")}`
                  : "—"}
              </p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
                Live Block Height
              </p>
            </div>

            <div>
              <p className="font-mono text-lg font-bold text-emerald-400 sm:text-xl">
                {QMS_TESTNET.chainId}
              </p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
                Verified Chain ID
              </p>
            </div>
          </div>
        </div>

        <HeroOrbital
          latestBlock={latestBlockNum}
          finalizedBlock={finalizedBlockNum}
          transactionsToday={stats?.transactionsToday ?? null}
          wsConnected={wsConnected}
          gasLabel={gasLabel}
        />
      </section>

      {/* 2. QMS PRIORITY & WORKS WITH WALLETS / ASSETS */}
      <WorksWithSection />

      {/* 3. HOW IT WORKS (3-STEP FLOW) */}
      <section id="how-it-works" className="space-y-8">
        <div className="space-y-2 text-center">
          <Badge variant="cyan" className="font-mono text-[11px] uppercase">
            How It Works
          </Badge>
          <h2 className="text-2xl font-bold tracking-tight text-[#F1F5FC] sm:text-3xl">
            From Wallet Connect to Verified Settlement
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              step: "01",
              tag: "Zero Setup",
              title: "Connect",
              description:
                "Connect MetaMask or Rabby and switch directly to QMS Testnet (Chain ID 19480) with one-click network configuration.",
              icon: Wallet,
              accent: "text-[#36C5D9] border-[#36C5D9]/35 bg-[#36C5D9]/10",
            },
            {
              step: "02",
              tag: "All-in-One",
              title: "Choose",
              description:
                "Send native QMS, generate QR payment links, split bills equally or custom across friends, or inspect live blocks.",
              icon: Layers,
              accent: "text-[#A78BFA] border-[#8665F7]/40 bg-[#8665F7]/15",
            },
            {
              step: "03",
              tag: "On-Chain Truth",
              title: "Verify",
              description:
                "Every payment is verified directly against QMS Testnet receipts and recorded to your persistent wallet-signed ledger.",
              icon: Zap,
              accent: "text-emerald-400 border-emerald-500/35 bg-emerald-500/10",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.step}
                className="qms-glass flex flex-col justify-between rounded-2xl border border-white/[0.08] p-6 transition-colors hover:border-[#8665F7]/35"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-2xl font-bold text-[#94A3B8]/50">
                      {card.step}
                    </span>
                    <span className="rounded-full border border-white/[0.08] bg-[#090E1B]/80 px-2.5 py-0.5 text-[11px] font-medium text-[#36C5D9]">
                      {card.tag}
                    </span>
                  </div>

                  <div
                    className={`mt-5 flex h-11 w-11 items-center justify-center rounded-xl border ${card.accent}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>

                  <h3 className="mt-4 text-lg font-semibold text-[#F1F5FC]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                    {card.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. BUILT FOR THE QMS ECOSYSTEM */}
      <section
        id="ecosystem"
        className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[0.95fr_1.05fr]"
      >
        <NodeMeshVisual
          latencyMs={head?.latencyMs ?? null}
          avgBlockTimeMs={stats?.averageBlockTimeMs ?? null}
          wsConnected={wsConnected}
        />

        <div className="space-y-5">
          <Badge variant="cyan" className="font-mono text-[11px] uppercase">
            Next-Gen Infrastructure
          </Badge>

          <div className="space-y-2">
            <h2 className="text-3xl font-bold tracking-tight text-[#F1F5FC] sm:text-4xl">
              Built for the{" "}
              <span className="bg-gradient-to-r from-[#36C5D9] to-[#A78BFA] bg-clip-text text-transparent">
                QMS Ecosystem
              </span>
            </h2>
            <p className="bg-gradient-to-r from-[#36C5D9] via-[#A78BFA] to-[#8665F7] bg-clip-text text-sm font-semibold text-transparent">
              Fast. Transparent. Onchain.
            </p>
          </div>

          <p className="text-sm leading-relaxed text-[#94A3B8]">
            QMS Pulse connects directly to official QMS Testnet HTTPS and
            WebSocket RPC endpoints alongside QMS Scan v2 explorer APIs—delivering
            real-time telemetry, duplicate-proof payment verification, and
            honest network reporting.
          </p>

          <div id="features" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              {
                title: "Native QMS Payments",
                desc: "Gas estimation, balance checks, and verified receipt confirmation.",
                icon: Send,
              },
              {
                title: "WebSocket Block Stream",
                desc: "Live wss://rpc.testnet.qms.finance newHeads with HTTPS failover.",
                icon: Activity,
              },
              {
                title: "Group Split Contract",
                desc: "Foundry-tested Solidity bill splitting with duplicate protection.",
                icon: Users,
              },
              {
                title: "Wallet-Signed Persistence",
                desc: "EIP-191 nonce auth with replay protection and RLS schema.",
                icon: ShieldCheck,
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="qms-glass rounded-xl border border-white/[0.08] p-4 transition-colors hover:border-[#36C5D9]/35"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090E1B]/80 text-[#36C5D9]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-[#F1F5FC]">
                        {feat.title}
                      </h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
                        {feat.desc}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <Button
            asChild
            size="sm"
            className="bg-gradient-to-r from-[#8665F7] to-[#6E4EE8] text-[#F1F5FC] hover:opacity-95"
          >
            <Link href="/intelligence">
              <span>Explore Block Intelligence</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      {/* 4. FAQ SECTION */}
      <FaqSection />

      {/* 5. BOTTOM CTA BANNER */}
      <section className="qms-glass qms-gradient-border overflow-hidden rounded-2xl border border-white/[0.08] px-6 py-12 text-center sm:px-10">
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#36C5D9]/30 bg-[#090E1B]/80 px-3 py-1 font-mono text-[11px] text-[#36C5D9]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>QMS TESTNET READY (CHAIN #{QMS_TESTNET.chainId})</span>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-[#F1F5FC] sm:text-4xl">
            Step Into Everyday{" "}
            <span className="bg-gradient-to-r from-[#36C5D9] to-[#A78BFA] bg-clip-text text-transparent">
              QMS Onchain.
            </span>
          </h2>

          <p className="text-sm text-[#94A3B8]">
            Send native QMS, share QR payment links, settle Group Splits, and
            monitor real-time network finality from one clean interface.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Button
              asChild
              size="lg"
              className="bg-gradient-to-r from-[#36C5D9] via-[#6D6AF4] to-[#8665F7] font-semibold text-[#F1F5FC]"
            >
              <Link href="/dashboard">
                <span>Launch QMS Pulse</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>

            <Button asChild variant="secondary" size="lg">
              <a
                href={QMS_TESTNET.faucetUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Droplets className="h-4 w-4 text-[#36C5D9]" aria-hidden="true" />
                <span>Get Testnet QMS</span>
              </a>
            </Button>
          </div>
        </div>

        <div className="mx-auto mt-10 grid max-w-4xl grid-cols-1 gap-3 border-t border-white/[0.08] pt-8 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Instant Pay",
              sub: "Native QMS Transfers",
              href: "/pay?tab=send",
              icon: Send,
              color: "text-[#36C5D9]",
            },
            {
              title: "QR & Links",
              sub: "Shareable Requests",
              href: "/pay?tab=links",
              icon: Link2,
              color: "text-[#A78BFA]",
            },
            {
              title: "Group Split",
              sub: "Multi-Party Settlement",
              href: "/pay?tab=split",
              icon: QrCode,
              color: "text-[#8665F7]",
            },
            {
              title: "Intelligence",
              sub: "Blocks & Finality",
              href: "/intelligence",
              icon: Blocks,
              color: "text-emerald-400",
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <Link
                key={tile.title}
                href={tile.href}
                className="rounded-xl border border-white/[0.08] bg-[#090E1B]/70 p-4 text-center transition-colors hover:border-[#8665F7]/40 hover:bg-[#101729]"
              >
                <Icon
                  className={`mx-auto h-4 w-4 ${tile.color}`}
                  aria-hidden="true"
                />
                <p className="mt-2 text-xs font-semibold text-[#F1F5FC]">
                  {tile.title}
                </p>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">{tile.sub}</p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
