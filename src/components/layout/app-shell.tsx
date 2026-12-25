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
    <div className="relative flex min-h-screen bg-[#F8FAFC] text-[#0B1120]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-[#0E57EB]/[0.06] blur-[120px]" />
        <div className="absolute -right-24 top-12 h-[360px] w-[360px] rounded-full bg-[#7C3AED]/[0.05] blur-[120px]" />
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
        <div className="border-t border-slate-200/90 bg-white/80 px-4 py-4 pb-20 text-[11px] text-[#475569] sm:px-6 lg:px-8 lg:pb-5">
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
