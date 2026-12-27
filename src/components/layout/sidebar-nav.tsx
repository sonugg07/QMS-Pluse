"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
  collapsed?: boolean;
  onToggleCollapse?: () => void;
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
      <QmsLogoMark className="h-9 w-9 shadow-sm" />
      {!compact ? (
        <div className="min-w-0">
          <p
            className={cn(
              "truncate text-sm font-bold tracking-wide",
              inverted ? "text-white" : "text-[#0F172A] dark:text-[#F1F5FC]"
            )}
          >
            QMS{" "}
            <span
              className={
                inverted
                  ? "text-[#A5F3FC]"
                  : "bg-gradient-to-r from-[#0D58F2] to-[#6D5DF6] bg-clip-text text-transparent"
              }
            >
              PULSE
            </span>
          </p>
          <p
            className={cn(
              "truncate text-[10px] font-medium uppercase tracking-widest",
              inverted ? "text-white/75" : "text-slate-500"
            )}
          >
            QMS Testnet
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function SidebarNav({
  onNavigate,
  collapsed = false,
  onToggleCollapse,
  className,
}: SidebarNavProps) {
  const pathname = usePathname();
  const { head, rpcStatus } = useQmsPulse();
  const { isConnected } = useAccount();

  return (
    <aside
      aria-label="Primary sidebar"
      className={cn(
        "flex h-full flex-col border-r border-slate-200/90 bg-white/95 text-[#0F172A] backdrop-blur-md transition-all duration-200",
        collapsed ? "w-20" : "w-72",
        className
      )}
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 px-4">
        <Link
          href="/"
          onClick={onNavigate}
          className="min-w-0 focus:outline-none"
        >
          <QmsBrandMark compact={collapsed} />
        </Link>
        {onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-[#F8FAFF] text-slate-500 transition-colors hover:border-[#0D58F2]/40 hover:text-[#0D58F2] lg:flex"
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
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
                title={collapsed ? `${item.label} — ${item.description}` : undefined}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group flex items-start gap-3 rounded-xl border px-3 py-2.5 transition-all duration-150",
                  collapsed && "justify-center px-2",
                  isActive
                    ? "border-[#0D58F2]/25 bg-gradient-to-r from-[#0D58F2]/[0.08] via-[#EEF2FF]/70 to-[#6D5DF6]/[0.08] text-[#0F172A] shadow-xs"
                    : "border-transparent text-slate-600 hover:border-slate-200/80 hover:bg-[#F8FAFF] hover:text-[#0F172A]"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                    isActive
                      ? "bg-gradient-to-br from-[#0D58F2] to-[#6D5DF6] text-white shadow-sm"
                      : "bg-slate-100 text-slate-500 group-hover:bg-[#0D58F2]/10 group-hover:text-[#0D58F2]"
                  )}
                >
                  <NavIcon icon={item.icon} className="h-4 w-4" />
                </span>

                {!collapsed ? (
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold leading-tight">
                        {item.label}
                      </span>
                      {isActive ? (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D58F2]"
                        />
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 group-hover:text-slate-600">
                      {item.description}
                    </p>
                  </div>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 space-y-2.5 border-t border-slate-200/80 p-3">
        <div className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2.5">
          <div
            className={cn(
              "flex items-center text-[11px]",
              collapsed ? "justify-center" : "justify-between gap-2"
            )}
          >
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  rpcStatus === "connected"
                    ? "bg-emerald-500"
                    : rpcStatus === "degraded"
                      ? "bg-amber-500"
                      : "bg-[#0D58F2]"
                )}
              />
              {!collapsed ? (
                <span className="font-semibold uppercase tracking-wider text-[#0F172A]">
                  {QMS_TESTNET.name}
                </span>
              ) : null}
            </div>
            {!collapsed ? (
              <span className="font-mono text-slate-600">
                {head
                  ? `#${head.latestBlockNumber.toLocaleString("en-US")}`
                  : `#${QMS_TESTNET.chainId}`}
              </span>
            ) : null}
          </div>
        </div>

        {!isConnected && !collapsed ? (
          <div className="[&>div]:w-full [&_button]:w-full [&_button]:justify-center">
            <WalletControls />
          </div>
        ) : null}
      </div>
    </aside>
  );
}
