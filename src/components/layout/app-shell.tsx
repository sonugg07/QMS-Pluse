"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SidebarNav } from "./sidebar-nav";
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
      <div className="relative flex min-h-screen flex-col bg-[#F8FAFC] text-[#0B1120]">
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
    <div className="relative flex min-h-screen bg-[#080C17] text-[#F1F5FC]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[linear-gradient(to_right,rgba(255,255,255,0.014)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.014)_1px,transparent_1px)] bg-[size:48px_48px]"
      >
        <div className="animate-qms-ambient absolute -left-32 -top-32 h-[440px] w-[440px] rounded-full bg-[#0E57EB]/[0.12] blur-[130px]" />
        <div className="animate-qms-ambient absolute -right-24 top-12 h-[380px] w-[380px] rounded-full bg-[#8665F7]/[0.09] blur-[120px]" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-[280px] w-[420px] rounded-full bg-[#36C5D9]/[0.06] blur-[120px]" />
      </div>

      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:w-64">
        <SidebarNav />
      </div>

      <MobileDrawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col lg:pl-64">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main
          key={pathname}
          className="animate-qms-fade-in mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          {children}
        </main>
        <div className="border-t border-white/[0.06] px-4 py-4 pb-20 text-[11px] text-[#94A3B8] sm:px-6 lg:px-8 lg:pb-5">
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
