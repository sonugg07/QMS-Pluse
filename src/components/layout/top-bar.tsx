"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Droplets, HelpCircle, Menu, Search } from "lucide-react";
import { PRIMARY_NAV_ITEMS } from "@/config/navigation";
import { QMS_TESTNET } from "@/config/network";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { RpcStatusButton } from "@/components/wallet/rpc-status-button";
import { WalletControls } from "@/components/wallet/wallet-controls";
import { NavIcon } from "./nav-icon";
import { QmsBrandMark } from "./sidebar-nav";

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [searchValue, setSearchValue] = useState("");

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = searchValue.trim();
    if (!trimmed) {
      router.push("/activity");
      return;
    }
    router.push(`/activity?q=${encodeURIComponent(trimmed)}`);
  }

  return (
    <header className="qms-adaptive-surface sticky top-0 z-30 shrink-0 border-b border-[#BFD8FF]/85 bg-gradient-to-r from-[#ECF3FF]/95 via-white/95 to-[#EFF4FF]/95 backdrop-blur-md dark:border-[#24345C] dark:bg-none dark:bg-[#10182B]/95">
      {/* Row 1: Streamlined Utility Header */}
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onOpenMobileMenu}
            className="text-slate-700 lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </Button>

          <Link href="/" className="shrink-0" aria-label="QMS Pulse Home">
            <QmsBrandMark />
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <form
            onSubmit={handleSearchSubmit}
            className="relative hidden w-44 md:block lg:w-56"
          >
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            <Input
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search tx or address…"
              aria-label="Quick search activity"
              className="h-8 rounded-full border-slate-200 bg-[#F8FAFF] pl-8 font-mono text-xs text-[#0F172A] placeholder:text-slate-400"
            />
          </form>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="hidden h-8 shrink-0 whitespace-nowrap rounded-full border-slate-200 bg-white px-3 text-xs text-[#0F172A] hover:border-[#0D58F2]/40 hover:text-[#0D58F2] md:inline-flex"
          >
            <a
              href={QMS_TESTNET.faucetUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Get Test QMS from Faucet"
            >
              <Droplets className="h-3.5 w-3.5 text-[#0D58F2]" aria-hidden="true" />
              <span>Faucet</span>
            </a>
          </Button>

          <Button
            asChild
            variant="outline"
            size="icon"
            aria-label="Open Help Center"
            title="Help & How It Works"
            className="h-8 w-8 shrink-0 rounded-full border-slate-200 bg-white text-[#0F172A] hover:border-[#0D58F2]/40 hover:text-[#0D58F2]"
          >
            <Link href="/help">
              <HelpCircle className="h-3.5 w-3.5 text-[#0D58F2]" aria-hidden="true" />
            </Link>
          </Button>

          <ThemeToggle />
          <RpcStatusButton />
          <WalletControls />
        </div>
      </div>

      {/* Row 2: Top Horizontal Section Navigation Bar (Desktop) */}
      <div className="hidden border-t border-[#C7DCFF]/75 bg-gradient-to-r from-[#E6F0FF]/90 via-[#EFF5FF]/90 to-[#EDEFFF]/90 dark:border-[#1E2B4D] dark:bg-none dark:bg-[#0E1629]/95 lg:block">
        <nav
          aria-label="Primary workspace navigation"
          className="mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.id}
                href={item.href}
                title={item.description}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-150",
                  isActive
                    ? "border-transparent bg-gradient-to-r from-[#0D58F2] to-[#6D5DF6] text-white shadow-sm"
                    : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-white hover:text-[#0D58F2]"
                )}
              >
                <NavIcon
                  icon={item.icon}
                  className={cn(
                    "h-3.5 w-3.5 shrink-0",
                    isActive ? "text-white" : "text-slate-500"
                  )}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
