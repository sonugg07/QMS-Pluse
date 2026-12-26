"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const pathname = usePathname();
  const isLanding = pathname === "/";

  if (isLanding) {
    return (
      <div className="relative flex min-h-screen flex-col bg-[#090E1B] text-[#F1F5FC]">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <div className="absolute -left-32 -top-32 h-[440px] w-[440px] rounded-full bg-[#0E57EB]/[0.12] blur-[130px]" />
          <div className="absolute -right-24 top-16 h-[380px] w-[380px] rounded-full bg-[#8665F7]/[0.1] blur-[130px]" />
        </div>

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
    <div className="relative flex min-h-screen bg-[#090E1B] text-[#F1F5FC]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-[#0E57EB]/[0.1] blur-[130px]" />
        <div className="absolute -right-24 top-12 h-[360px] w-[360px] rounded-full bg-[#8665F7]/[0.08] blur-[120px]" />
      </div>

      <div
        className={cn(
          "hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block transition-all duration-200",
          sidebarCollapsed ? "lg:w-20" : "lg:w-72"
        )}
      >
        <SidebarNav
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        />
      </div>

      <MobileDrawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} />

      <div
        className={cn(
          "relative z-10 flex min-w-0 flex-1 flex-col transition-all duration-200",
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-72"
        )}
      >
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main
          key={pathname}
          className="animate-qms-fade-in mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          {children}
        </main>
        <div className="border-t border-white/[0.06] bg-[#0B1120]/60 px-4 py-4 pb-20 text-[11px] text-[#94A3B8] sm:px-6 lg:px-8 lg:pb-5">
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
