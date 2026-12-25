"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Blocks,
  Droplets,
  Menu,
  Plus,
  Search,
  Send,
} from "lucide-react";
import { useAccount } from "wagmi";
import { QMS_TESTNET } from "@/config/network";
import { cn, truncateHex } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QmsLogoMark } from "@/components/ui/qms-logo";
import { RpcStatusButton } from "@/components/wallet/rpc-status-button";
import { WalletControls } from "@/components/wallet/wallet-controls";
import { QmsBrandMark } from "./sidebar-nav";

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { address, isConnected } = useAccount();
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
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#080C17]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenMobileMenu}
          className="lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <Link href="/" className="lg:hidden" aria-label="QMS Pulse Home">
          <QmsBrandMark compact />
        </Link>

        {/* Reference-style active asset/network pill */}
        <div className="hidden items-center gap-2.5 rounded-full border border-white/[0.09] bg-[#101729]/95 py-1 pl-1.5 pr-3 xl:flex">
          <QmsLogoMark className="h-7 w-7 rounded-full" />
          <div className="leading-tight">
            <p className="text-[11px] font-semibold text-[#F1F5FC]">
              QMS / #{QMS_TESTNET.chainId}
            </p>
            <p className="font-mono text-[10px] text-[#94A3B8]">
              {isConnected && address ? truncateHex(address) : QMS_TESTNET.name}
            </p>
          </div>
        </div>

        {/* Circular '+' quick action pill */}
        <Link
          href="/pay?tab=send"
          title="Quick Send QMS"
          aria-label="New QMS Payment"
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.09] bg-[#101729] text-[#CBD5E1] transition-colors hover:border-[#0B5FFF]/50 hover:bg-[#0B5FFF]/20 hover:text-white xl:flex"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </Link>

        {/* Quick-switch circular workspace mode pills */}
        <div className="hidden items-center gap-1 rounded-full border border-white/[0.07] bg-[#0D1322] p-1 md:flex">
          {[
            { href: "/pay", label: "QMS Pay", icon: Send },
            { href: "/intelligence", label: "Intelligence", icon: Blocks },
            { href: "/activity", label: "Activity", icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full transition-colors",
                  active
                    ? "bg-[#0B5FFF] text-white shadow-sm"
                    : "text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F1F5FC]"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            );
          })}
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="relative hidden w-full max-w-xs sm:block lg:max-w-sm"
        >
          <Search
            className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#94A3B8]"
            aria-hidden="true"
          />
          <Input
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Search tx hash, address, or note…"
            aria-label="Quick search activity"
            className="h-9 rounded-full border-white/[0.08] bg-[#101729]/90 pl-9 font-mono text-xs text-[#F1F5FC] placeholder:text-[#94A3B8]"
          />
        </form>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="hidden rounded-full border-white/10 bg-[#101729]/90 text-xs hover:border-[#36C5D9]/40 xl:inline-flex"
        >
          <a
            href={QMS_TESTNET.faucetUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Droplets className="h-3.5 w-3.5 text-[#36C5D9]" aria-hidden="true" />
            <span>Get Test QMS</span>
          </a>
        </Button>

        <RpcStatusButton />
        <WalletControls />
      </div>
    </header>
  );
}
