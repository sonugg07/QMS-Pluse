"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccount } from "wagmi";
import { PRIMARY_NAV_ITEMS } from "@/config/navigation";
import { QMS_TESTNET } from "@/config/network";
import { cn } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { QmsLogoMark } from "@/components/ui/qms-logo";
import { WalletControls } from "@/components/wallet/wallet-controls";
import { NavIcon } from "./nav-icon";

interface SidebarNavProps {
  onNavigate?: () => void;
  className?: string;
}

export function QmsBrandMark({
  compact = false,
  inverted = false,
}: {
  compact?: boolean;
  inverted?: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <QmsLogoMark className="h-9 w-9 shadow-[0_6px_18px_-4px_rgba(14,87,235,0.45)]" />
      {!compact ? (
        <div className="min-w-0">
          <p
            className={cn(
              "truncate text-sm font-bold tracking-wide",
              inverted ? "text-white" : "text-[#0B1120]"
            )}
          >
            QMS{" "}
            <span
              className={cn(
                inverted
                  ? "text-cyan-200"
                  : "bg-gradient-to-r from-[#0E57EB] to-[#7C3AED] bg-clip-text text-transparent"
              )}
            >
              PULSE
            </span>
          </p>
          <p
            className={cn(
              "truncate text-[10px] font-medium uppercase tracking-widest",
              inverted ? "text-blue-100" : "text-[#64748B]"
            )}
          >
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
        "flex h-full w-64 flex-col border-r border-slate-200/90 bg-white",
        className
      )}
    >
      <div className="flex h-16 shrink-0 items-center border-b border-slate-200/80 px-5">
        <Link href="/" onClick={onNavigate} className="focus:outline-none">
          <QmsBrandMark />
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-5">
        <nav className="space-y-2" aria-label="Main navigation">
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
                  "group flex items-center justify-between gap-3 rounded-2xl px-3 py-2 text-sm font-medium transition-all duration-150",
                  isActive
                    ? "border border-blue-200 bg-blue-50/90 text-[#0B1120] shadow-xs"
                    : "border border-transparent text-[#475569] hover:bg-slate-50 hover:text-[#0B1120]"
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all",
                      isActive
                        ? "bg-gradient-to-br from-[#0E57EB] to-[#7C3AED] text-white shadow-[0_6px_16px_-4px_rgba(14,87,235,0.65)]"
                        : "bg-slate-100 text-[#64748B] group-hover:bg-blue-50 group-hover:text-[#0E57EB]"
                    )}
                  >
                    <NavIcon icon={item.icon} className="h-4 w-4" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </div>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-[#0E57EB]"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 space-y-2.5 border-t border-slate-200/80 p-3.5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  rpcStatus === "connected"
                    ? "bg-emerald-500"
                    : rpcStatus === "degraded"
                      ? "bg-amber-500"
                      : "bg-[#0E57EB]"
                )}
              />
              <span className="font-semibold uppercase tracking-wider text-[#0B1120]">
                {QMS_TESTNET.name}
              </span>
            </div>
            <span className="font-mono text-[#475569]">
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
