"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Droplets, HelpCircle, Menu, Search, Send } from "lucide-react";
import { useAccount } from "wagmi";
import { QMS_TESTNET } from "@/config/network";
import { truncateHex } from "@/lib/utils";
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
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/90 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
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

        <Link href="/" className="shrink-0 lg:hidden" aria-label="QMS Pulse Home">
          <QmsBrandMark compact />
        </Link>

        <div className="hidden shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full border border-slate-200 bg-[#F8FAFF] py-1 pl-1.5 pr-3.5 xl:flex">
          <QmsLogoMark className="h-7 w-7 shrink-0 rounded-lg" />
          <div className="leading-tight whitespace-nowrap">
            <p className="text-[11px] font-semibold text-[#0F172A]">
              {QMS_TESTNET.name} · #{QMS_TESTNET.chainId}
            </p>
            <p className="font-mono text-[10px] text-slate-500">
              {isConnected && address ? truncateHex(address) : "Wallet not connected"}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="relative hidden min-w-[180px] flex-1 max-w-xs sm:block lg:max-w-sm"
        >
          <Search
            className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <Input
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Search tx hash, address, or activity…"
            aria-label="Quick search activity"
            className="h-9 rounded-full border-slate-200 bg-[#F8FAFF] pl-9 font-mono text-xs text-[#0F172A] placeholder:text-slate-400"
          />
        </form>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="hidden shrink-0 whitespace-nowrap rounded-full border-slate-200 bg-white text-xs text-[#0F172A] hover:border-[#0D58F2]/40 hover:text-[#0D58F2] xl:inline-flex"
        >
          <a
            href={QMS_TESTNET.faucetUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Droplets className="h-3.5 w-3.5 text-[#0D58F2]" aria-hidden="true" />
            <span>Get Test QMS</span>
          </a>
        </Button>

        <Button
          asChild
          variant="outline"
          size="sm"
          className="hidden shrink-0 whitespace-nowrap rounded-full border-slate-200 bg-white text-xs text-[#0F172A] hover:border-[#6D5DF6]/40 hover:text-[#6D5DF6] md:inline-flex"
        >
          <Link href="/pay">
            <Send className="h-3.5 w-3.5 text-[#6D5DF6]" aria-hidden="true" />
            <span>Pay</span>
          </Link>
        </Button>

        <Button
          asChild
          variant="outline"
          size="sm"
          aria-label="Open Help Center"
          className="shrink-0 whitespace-nowrap rounded-full border-slate-200 bg-white text-xs text-[#0F172A] hover:border-[#0D58F2]/40 hover:text-[#0D58F2]"
        >
          <Link href="/help">
            <HelpCircle className="h-3.5 w-3.5 text-[#0D58F2]" aria-hidden="true" />
            <span className="hidden sm:inline">Help</span>
          </Link>
        </Button>

        <RpcStatusButton />
        <WalletControls />
      </div>
    </header>
  );
}
