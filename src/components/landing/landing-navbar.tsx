"use client";

import { useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QmsLogoMark } from "@/components/ui/qms-logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { WalletControls } from "@/components/wallet/wallet-controls";

const LANDING_NAV = [
  { label: "Overview", href: "/dashboard" },
  { label: "QMS Pay", href: "/pay" },
  { label: "Strategy Lab", href: "/strategy" },
  { label: "Governance", href: "/governance" },
  { label: "How It Works", href: "/#how-it-works" },
] as const;

export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="qms-landing-header sticky top-0 z-40 w-full border-b border-white/20 text-white shadow-[0_8px_28px_rgba(30,41,59,0.22)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex shrink-0 items-center gap-3">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap focus:outline-none"
          >
            <QmsLogoMark className="h-9 w-9 shrink-0 rounded-xl border border-white/25 shadow-sm" />
            <span className="whitespace-nowrap text-sm font-bold tracking-tight text-white sm:text-base">
              QMS Pulse
            </span>
          </Link>
        </div>

        <nav
          aria-label="Landing navigation"
          className="hidden shrink-0 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 py-1 lg:flex"
        >
          {LANDING_NAV.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/15 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle tone="on-dark" className="hidden sm:inline-flex" />

          <div className="hidden shrink-0 sm:block">
            <WalletControls tone="on-blue" />
          </div>

          <Button
            asChild
            size="sm"
            className="shrink-0 whitespace-nowrap rounded-full border border-white/30 bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] px-4 text-xs font-semibold text-white shadow-[0_6px_20px_rgba(79,70,229,0.45)] transition-all hover:brightness-110"
          >
            <Link href="/dashboard">
              <span>Launch App</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>

          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-white hover:bg-white/15 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm lg:hidden" />
              <Dialog.Content
                aria-describedby={undefined}
                className="qms-adaptive-surface fixed inset-y-0 right-0 z-50 flex w-72 flex-col border-l border-slate-200 bg-white p-5 text-[#0F172A] shadow-2xl focus:outline-none dark:border-slate-700/70 dark:bg-[#0F172A] dark:text-[#F1F5FC] lg:hidden"
              >
                <div className="flex items-center justify-between">
                  <Dialog.Title className="text-sm font-semibold text-[#0F172A]">
                    QMS Pulse Menu
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Close navigation menu"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </Dialog.Close>
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2">
                    <span className="text-xs font-medium text-slate-600">
                      Theme
                    </span>
                    <ThemeToggle showLabels />
                  </div>
                  <WalletControls />
                </div>

                <nav className="mt-6 flex flex-col gap-1" aria-label="Mobile menu">
                  {LANDING_NAV.map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0D58F2]"
                    >
                      {item.label}
                    </Link>
                  ))}
                  <Link
                    href="/activity"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0D58F2]"
                  >
                    Activity Center
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0D58F2]"
                  >
                    Settings
                  </Link>
                  <Link
                    href="/help"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#0D58F2] hover:bg-blue-50"
                  >
                    Help Center
                  </Link>
                </nav>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}
