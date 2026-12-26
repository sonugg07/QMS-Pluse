"use client";

import Link from "next/link";
import { BookOpen, ExternalLink, Globe, Send } from "lucide-react";
import { QMS_OFFICIAL_RESOURCES, QMS_TESTNET } from "@/config/network";
import { formatDurationMs } from "@/lib/format";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { QmsBrandMark } from "./sidebar-nav";

function SocialIcon({ kind }: { kind: "x" | "telegram" | "docs" | "website" }) {
  if (kind === "x") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  if (kind === "telegram") return <Send className="h-4 w-4" aria-hidden="true" />;
  if (kind === "docs") return <BookOpen className="h-4 w-4" aria-hidden="true" />;
  return <Globe className="h-4 w-4" aria-hidden="true" />;
}

export function Footer() {
  const { rpcStatus, transportMode, head } = useQmsPulse();

  const statusText =
    rpcStatus === "connected"
      ? transportMode === "websocket"
        ? "Operational · WS"
        : "Operational"
      : rpcStatus === "degraded"
        ? "Backup RPC"
        : rpcStatus === "connecting"
          ? "Connecting…"
          : "Offline";

  const statusColor =
    rpcStatus === "connected"
      ? "text-emerald-400"
      : rpcStatus === "degraded"
        ? "text-amber-400"
        : rpcStatus === "connecting"
          ? "text-[#36C5D9]"
          : "text-red-400";

  const dotColor =
    rpcStatus === "connected"
      ? "bg-emerald-400"
      : rpcStatus === "degraded"
        ? "bg-amber-400"
        : rpcStatus === "connecting"
          ? "bg-[#36C5D9]"
          : "bg-red-400";

  return (
    <footer className="border-t border-white/[0.08] bg-[#0B1120] text-[#F1F5FC]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-[1.35fr_0.9fr_1fr_1fr]">
          {/* Brand & Socials */}
          <div className="space-y-4">
            <Link href="/" className="inline-block focus:outline-none">
              <QmsBrandMark inverted />
            </Link>
            <p className="max-w-sm text-xs leading-relaxed text-[#94A3B8]">
              An independent QMS ecosystem workspace for{" "}
              <span className="font-semibold text-[#F1F5FC]">
                {QMS_TESTNET.name}
              </span>
              . Native payments, privacy memos, strategy execution, governance,
              and live network intelligence.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {(
                [
                  {
                    kind: "x",
                    label: "QMS on X",
                    href: "https://x.com/QMSnetwork",
                  },
                  {
                    kind: "telegram",
                    label: "QMS Telegram",
                    href: "https://t.me/QMSNetworkOfficial",
                  },
                  {
                    kind: "docs",
                    label: "QMS Documentation",
                    href: "https://docs.qms.finance/",
                  },
                  {
                    kind: "website",
                    label: "QMS Website",
                    href: "https://qms.finance/",
                  },
                ] as const
              ).map((social) => (
                <a
                  key={social.kind}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  title={social.label}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#101729] text-[#CBD5E1] transition-colors hover:border-[#8665F7]/40 hover:text-white"
                >
                  <SocialIcon kind={social.kind} />
                </a>
              ))}

              {QMS_TESTNET.repositoryUrl ? (
                <a
                  href={QMS_TESTNET.repositoryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Source Repository on GitHub"
                  title="Source Repository on GitHub"
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-[#101729] px-3 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#8665F7]/40 hover:text-white"
                >
                  <span>GitHub</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>

          {/* Workspace Modules (No Group Split or QR Links) */}
          <div className="space-y-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#F1F5FC]">
              Workspace
            </h2>
            <ul className="space-y-2 text-xs text-[#94A3B8]">
              <li>
                <Link
                  href="/dashboard"
                  className="transition-colors hover:text-[#F1F5FC]"
                >
                  Overview
                </Link>
              </li>
              <li>
                <Link
                  href="/pay"
                  className="transition-colors hover:text-[#F1F5FC]"
                >
                  QMS Pay
                </Link>
              </li>
              <li>
                <Link
                  href="/strategy"
                  className="transition-colors hover:text-[#F1F5FC]"
                >
                  Strategy Lab
                </Link>
              </li>
              <li>
                <Link
                  href="/governance"
                  className="transition-colors hover:text-[#F1F5FC]"
                >
                  Governance &amp; Rewards
                </Link>
              </li>
              <li>
                <Link
                  href="/intelligence"
                  className="transition-colors hover:text-[#F1F5FC]"
                >
                  Block Intelligence
                </Link>
              </li>
              <li>
                <Link
                  href="/activity"
                  className="transition-colors hover:text-[#F1F5FC]"
                >
                  Activity Center
                </Link>
              </li>
              <li>
                <Link
                  href="/settings"
                  className="transition-colors hover:text-[#F1F5FC]"
                >
                  Settings
                </Link>
              </li>
              <li>
                <Link
                  href="/help"
                  className="transition-colors hover:text-[#F1F5FC]"
                >
                  Help &amp; How It Works
                </Link>
              </li>
            </ul>
          </div>

          {/* Official QMS Ecosystem Resources */}
          <div className="space-y-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#F1F5FC]">
              Official QMS Resources
            </h2>
            <ul className="space-y-2 text-xs text-[#94A3B8]">
              {QMS_OFFICIAL_RESOURCES.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-[#F1F5FC]"
                  >
                    <span>{item.label}</span>
                    <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Live Network Status Card */}
          <div className="space-y-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#F1F5FC]">
              Network Status
            </h2>
            <div className="rounded-xl border border-white/[0.08] bg-[#101729] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                  <span className="font-medium text-[#F1F5FC]">
                    {QMS_TESTNET.name}
                  </span>
                </div>
                <span className={`font-mono text-[11px] ${statusColor}`}>
                  {statusText}
                </span>
              </div>

              <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Chain ID</span>
                  <span className="font-mono text-[#F1F5FC]">
                    {QMS_TESTNET.chainId}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Latest Block</span>
                  <span className="font-mono text-[#36C5D9]">
                    {head
                      ? `#${head.latestBlockNumber.toLocaleString("en-US")}`
                      : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">RPC Latency</span>
                  <span className="font-mono text-[#F1F5FC]">
                    {head ? formatDurationMs(head.latencyMs) : "—"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Testnet Disclaimer Bar */}
        <div className="mt-10 flex flex-col gap-3 border-t border-white/[0.07] pt-6 text-[11px] text-[#94A3B8] sm:flex-row sm:items-center sm:justify-between">
          <p>
            Built for QMS Testnet · Independent community tool (not an official
            QMS product or endorsed by QMS).
          </p>
          <p className="max-w-xl sm:text-right">
            QMS Testnet may be reset by network operators; on-chain balances and
            transactions are not guaranteed to persist across resets. App
            metadata is labeled separately from verified on-chain state.
          </p>
        </div>
      </div>
    </footer>
  );
}
