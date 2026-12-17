"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccount } from "wagmi";
import { PRIMARY_NAV_ITEMS } from "@/config/navigation";
import { QMS_TESTNET } from "@/config/network";
import { cn } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { WalletControls } from "@/components/wallet/wallet-controls";
import { NavIcon } from "./nav-icon";

interface SidebarNavProps {
  onNavigate?: () => void;
  className?: string;
}

export function QmsBrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-[#8665F7]/35 shadow-[0_0_20px_-6px_rgba(134,101,247,0.65)]">
        <Image
          src="/qms-pulse-logo.jpg"
          alt="QMS Pulse logo"
          width={36}
          height={36}
          className="h-full w-full object-cover"
          priority
        />
      </div>
      {!compact ? (
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-wide text-[#F1F5FC]">
            QMS{" "}
            <span className="bg-gradient-to-r from-[#36C5D9] to-[#A78BFA] bg-clip-text text-transparent">
              PULSE
            </span>
          </p>
          <p className="truncate text-[10px] font-medium uppercase tracking-widest text-[#94A3B8]">
            Testnet Suite
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function SidebarNav({ onNavigate, className }: SidebarNavProps) {
  const pathname = usePathname();
  const { head, rpcStatus } = useQmsPulse();
  const { isConnected } = useAccount();

  return (
    <aside
      aria-label="Primary sidebar"
      className={cn(
        "flex h-full w-64 flex-col border-r border-white/[0.07] bg-[#070B16]/95 backdrop-blur-md",
        className
      )}
    >
      <div className="flex h-16 shrink-0 items-center border-b border-white/[0.06] px-5">
        <Link href="/" onClick={onNavigate} className="focus:outline-none">
          <QmsBrandMark />
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        <nav className="space-y-1.5" aria-label="Main navigation">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150",
                  isActive
                    ? "border border-[#8665F7]/35 bg-gradient-to-r from-[#36C5D9]/15 via-[#8665F7]/20 to-[#8665F7]/10 text-[#F1F5FC] shadow-[0_6px_20px_-10px_rgba(134,101,247,0.65)]"
                    : "border border-transparent text-[#94A3B8] hover:bg-[#101729] hover:text-[#F1F5FC]"
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <NavIcon
                    icon={item.icon}
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      isActive
                        ? "text-[#36C5D9]"
                        : "text-[#94A3B8] group-hover:text-[#A78BFA]"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#36C5D9]"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 space-y-2.5 border-t border-white/[0.07] p-3.5">
        <div className="rounded-xl border border-white/[0.07] bg-[#0D1426] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5">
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
              <span className="font-semibold uppercase tracking-wider text-[#CBD5E1]">
                {QMS_TESTNET.name}
              </span>
            </div>
            <span className="font-mono text-[#94A3B8]">
              {head
                ? `#${head.latestBlockNumber.toLocaleString("en-US")}`
                : `#${QMS_TESTNET.chainId}`}
            </span>
          </div>
        </div>

        {!isConnected ? (
          <div className="[&>div]:w-full [&_button]:w-full [&_button]:justify-center">
            <WalletControls />
          </div>
        ) : null}
      </div>
    </aside>
  );
}
