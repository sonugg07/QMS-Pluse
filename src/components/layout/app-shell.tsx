"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { TopBar } from "./top-bar";
import { MobileBottomNav, MobileDrawer } from "./mobile-nav";
import { Footer } from "./footer";
import { LandingNavbar } from "@/components/landing/landing-navbar";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const isLanding = pathname === "/";

  if (isLanding) {
    return (
      <div className="relative flex min-h-screen flex-col bg-[#F8FAFF] text-[#0F172A] dark:bg-[#0B1120] dark:text-[#F1F5FC]">
        <LandingNavbar />

        <main className="animate-qms-fade-in relative z-10 w-full flex-1">
          {children}
        </main>

        <div className="relative z-10">
          <Footer />
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-[linear-gradient(180deg,#E8F1FE_0%,#F1F6FF_48%,#F7FAFF_100%)] text-[#0F172A] dark:bg-none dark:bg-[#0B1120] dark:text-[#F1F5FC]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-32 -top-32 h-[460px] w-[460px] rounded-full bg-[#0D58F2]/[0.11] blur-[140px]" />
        <div className="absolute -right-24 top-16 h-[400px] w-[400px] rounded-full bg-[#6D5DF6]/[0.09] blur-[130px]" />
        <div className="absolute -bottom-36 left-1/3 h-[440px] w-[540px] rounded-full bg-[#38BDF8]/[0.10] blur-[145px]" />
        <div className="absolute -bottom-28 right-12 h-[340px] w-[380px] rounded-full bg-[#36C5D9]/[0.08] blur-[130px]" />
      </div>

      <MobileDrawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main
          key={pathname}
          className="qms-adaptive-surface animate-qms-fade-in mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          {children}
        </main>
        <div className="border-t border-[#C4DCFF]/80 bg-[#ECF3FF]/90 px-4 py-4 pb-20 text-[11px] text-slate-600 dark:border-[#24345C] dark:bg-[#0E1629]/95 dark:text-slate-400 sm:px-6 lg:px-8 lg:pb-5">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span>
              QMS Pulse · Independent workspace for QMS Testnet (Chain 19480)
            </span>
            <span>
              Testnet balances may reset; app records are labeled separately from
              on-chain state.
            </span>
          </div>
        </div>
      </div>

      <MobileBottomNav />
    </div>
  );
}
