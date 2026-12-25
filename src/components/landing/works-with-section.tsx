"use client";

import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { QMS_ECOSYSTEM_ASSETS, SUPPORTED_WALLETS } from "@/config/logos";
import { QMS_TESTNET } from "@/config/network";
import { Badge } from "@/components/ui/badge";

export function WorksWithSection() {
  return (
    <section id="works-with" className="space-y-8">
      {/* QMS Primary Currency Highlight + Works With Wallets */}
      <div className="qms-glass qms-gradient-border rounded-2xl border border-white/[0.08] p-6 sm:p-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          {/* Left: QMS Priority Spotlight */}
          <div className="space-y-4">
            <Badge variant="cyan" className="font-mono text-[11px] uppercase">
              QMS First · Chain #{QMS_TESTNET.chainId}
            </Badge>

            <div className="flex items-center gap-4">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-[#36C5D9]/45 shadow-[0_0_28px_-6px_rgba(54,197,217,0.65)]">
                <Image
                  src="/qms-pulse-logo.svg"
                  alt="QMS Native Currency"
                  width={56}
                  height={56}
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[#F1F5FC] sm:text-2xl">
                  Powered by Native{" "}
                  <span className="bg-gradient-to-r from-[#36C5D9] to-[#A78BFA] bg-clip-text text-transparent">
                    QMS
                  </span>
                </h2>
                <p className="text-xs font-medium text-[#36C5D9]">
                  Primary Gas, Payments &amp; Settlement Asset
                </p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#94A3B8] sm:text-sm">
              Every transfer, QR request, and Group Split contract settlement in
              QMS Pulse runs natively on{" "}
              <span className="text-[#F1F5FC]">{QMS_TESTNET.name}</span> with
              instant EVM wallet compatibility.
            </p>

            {/* QMS Prominent + EVM Ecosystem Asset Logos */}
            <div className="space-y-2 pt-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Primary Asset &amp; EVM Ecosystem Standards
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {QMS_ECOSYSTEM_ASSETS.map((asset) => (
                  <div
                    key={asset.symbol}
                    title={`${asset.name} — ${asset.role}`}
                    className={
                      asset.isPrimary
                        ? "flex items-center gap-2 rounded-xl border border-[#36C5D9]/45 bg-gradient-to-r from-[#36C5D9]/15 to-[#8665F7]/20 px-3 py-1.5 shadow-[0_0_20px_-8px_rgba(54,197,217,0.6)]"
                        : "flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#090E1B]/75 px-2.5 py-1.5 opacity-90"
                    }
                  >
                    <Image
                      src={asset.logo}
                      alt={asset.name}
                      width={20}
                      height={20}
                      className="h-5 w-5 rounded-full object-cover"
                    />
                    <span className="font-mono text-xs font-semibold text-[#F1F5FC]">
                      {asset.symbol}
                    </span>
                    {asset.isPrimary ? (
                      <span className="rounded bg-[#36C5D9]/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#36C5D9]">
                        Primary
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Works With Wallets Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#F1F5FC]">
                Works With Leading EVM Wallets
              </p>
              <span className="font-mono text-[11px] text-[#94A3B8]">
                EIP-1193 / EIP-6963
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {SUPPORTED_WALLETS.map((wallet) => (
                <a
                  key={wallet.id}
                  href={wallet.installUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-[#090E1B]/70 p-3.5 text-center transition-all duration-150 hover:border-[#8665F7]/45 hover:bg-[#151F35]"
                >
                  <div className="relative h-10 w-10 overflow-hidden rounded-xl border border-white/10 bg-[#101729] transition-transform duration-150 group-hover:scale-105">
                    <Image
                      src={wallet.logo}
                      alt={wallet.name}
                      width={40}
                      height={40}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-medium text-[#CBD5E1] group-hover:text-[#F1F5FC]">
                      {wallet.name.replace(" Wallet", "")}
                    </span>
                    <ArrowUpRight
                      className="h-3 w-3 text-[#94A3B8] opacity-0 transition-opacity group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </div>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
