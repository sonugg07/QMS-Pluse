"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, HelpCircle } from "lucide-react";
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
}: {
  compact?: boolean;
  inverted?: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <QmsLogoMark className="h-9 w-9 shadow-sm" />
      {!compact ? (
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-wide text-[#F1F5FC]">
            QMS{" "}
            <span className="bg-gradient-to-r from-[#36C5D9] to-[#A78BFA] bg-clip-text text-transparent">
              PULSE
            </span>
          </p>
          <p className="truncate text-[10px] font-medium uppercase tracking-widest text-[#94A3B8]">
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
        "flex h-full flex-col border-r border-white/[0.07] bg-[#0B1120]/95 backdrop-blur-md transition-all duration-200",
        collapsed ? "w-20" : "w-72",
        className
      )}
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.06] px-4">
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
            className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#101729] text-[#94A3B8] transition-colors hover:border-[#8665F7]/40 hover:text-[#F1F5FC] lg:flex"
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
                    ? "border-[#8665F7]/40 bg-gradient-to-r from-[#0E57EB]/20 via-[#15203B] to-[#8665F7]/15 text-[#F1F5FC] shadow-sm"
                    : "border-transparent text-[#94A3B8] hover:border-white/[0.06] hover:bg-[#101729] hover:text-[#F1F5FC]"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                    isActive
                      ? "bg-gradient-to-br from-[#0E57EB] to-[#8665F7] text-white"
                      : "bg-[#101729] text-[#94A3B8] group-hover:bg-[#151F35] group-hover:text-[#36C5D9]"
                  )}
                >
                  <NavIcon icon={item.icon} className="h-4 w-4" />
                </span>

                {!collapsed ? (
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium leading-tight">
                        {item.label}
                      </span>
                      {isActive ? (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#36C5D9]"
                        />
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[#64748B] group-hover:text-[#94A3B8]">
                      {item.description}
                    </p>
                  </div>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 space-y-2.5 border-t border-white/[0.07] p-3">
        <Link
          href="/help"
          onClick={onNavigate}
          title={collapsed ? "Help & How It Works" : undefined}
          className={cn(
            "flex items-center gap-2 rounded-xl border border-white/[0.07] bg-[#101729] px-3 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#36C5D9]/35 hover:text-[#F1F5FC]",
            collapsed && "justify-center px-2"
          )}
        >
          <HelpCircle
            className="h-3.5 w-3.5 shrink-0 text-[#36C5D9]"
            aria-hidden="true"
          />
          {!collapsed ? (
            <span className="truncate">Help &amp; How It Works</span>
          ) : null}
        </Link>

        <div className="rounded-xl border border-white/[0.07] bg-[#101729] px-3 py-2.5">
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
                    ? "bg-emerald-400"
                    : rpcStatus === "degraded"
                      ? "bg-amber-400"
                      : "bg-[#36C5D9]"
                )}
              />
              {!collapsed ? (
                <span className="font-semibold uppercase tracking-wider text-[#E7ECF5]">
                  {QMS_TESTNET.name}
                </span>
              ) : null}
            </div>
            {!collapsed ? (
              <span className="font-mono text-[#94A3B8]">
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
