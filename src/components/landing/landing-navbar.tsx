"use client";

import { useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QmsLogoMark } from "@/components/ui/qms-logo";
import { RpcStatusButton } from "@/components/wallet/rpc-status-button";
import { WalletControls } from "@/components/wallet/wallet-controls";

const LANDING_NAV = [
  { label: "Overview", href: "/dashboard", isRoute: true },
  { label: "QMS Pay", href: "/pay", isRoute: true },
  { label: "Strategy Lab", href: "/strategy", isRoute: true },
  { label: "Governance", href: "/governance", isRoute: true },
  { label: "Network", href: "/intelligence", isRoute: true },
  { label: "How It Works", href: "/#how-it-works", isRoute: false },
  { label: "FAQ", href: "/#faq", isRoute: false },
] as const;

export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/[0.08] bg-[#090E1B]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 focus:outline-none">
            <QmsLogoMark className="h-9 w-9 shadow-sm" />
            <span className="text-sm font-bold tracking-tight text-[#F1F5FC] sm:text-base">
              QMS Pulse
            </span>
          </Link>

          <div className="hidden md:block">
            <RpcStatusButton />
          </div>
        </div>

        <nav
          aria-label="Landing navigation"
          className="hidden items-center gap-1 rounded-full border border-white/[0.08] bg-[#101729] px-2 py-1 lg:flex"
        >
          {LANDING_NAV.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-white/[0.06] hover:text-[#F1F5FC]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <WalletControls />
          </div>

          <Button
            asChild
            size="sm"
            className="rounded-full bg-gradient-to-r from-[#0E57EB] to-[#8665F7] px-4 text-xs font-semibold text-white shadow-sm hover:opacity-95"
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
                className="text-[#F1F5FC] hover:bg-white/[0.08] lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm lg:hidden" />
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 right-0 z-50 flex w-72 flex-col border-l border-white/[0.08] bg-[#0B1120] p-5 text-[#F1F5FC] shadow-2xl focus:outline-none lg:hidden"
              >
                <div className="flex items-center justify-between">
                  <Dialog.Title className="text-sm font-semibold text-[#F1F5FC]">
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
                  <RpcStatusButton />
                  <WalletControls />
                </div>

                <nav className="mt-6 flex flex-col gap-1" aria-label="Mobile menu">
                  {LANDING_NAV.map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F35] hover:text-[#F1F5FC]"
                    >
                      {item.label}
                    </Link>
                  ))}
                  <Link
                    href="/activity"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F35] hover:text-[#F1F5FC]"
                  >
                    Activity Center
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F35] hover:text-[#F1F5FC]"
                  >
                    Settings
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
