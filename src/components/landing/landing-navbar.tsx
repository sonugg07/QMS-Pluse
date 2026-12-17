"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { Menu, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RpcStatusButton } from "@/components/wallet/rpc-status-button";
import { WalletControls } from "@/components/wallet/wallet-controls";

const LANDING_ANCHORS = [
  { label: "Dashboard", href: "/dashboard", isRoute: true },
  { label: "Features", href: "#features", isRoute: false },
  { label: "How It Works", href: "#how-it-works", isRoute: false },
  { label: "QMS Ecosystem", href: "#ecosystem", isRoute: false },
  { label: "FAQ", href: "#faq", isRoute: false },
] as const;

export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/[0.06] bg-[#090E1B]/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Brand + Live Network Pill */}
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 focus:outline-none">
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-[#8665F7]/40 shadow-[0_0_20px_-6px_rgba(134,101,247,0.75)]">
              <Image
                src="/qms-pulse-logo.jpg"
                alt="QMS Pulse logo"
                width={36}
                height={36}
                className="h-full w-full object-cover"
                priority
              />
            </div>
            <span className="text-sm font-bold tracking-wide text-[#F1F5FC] sm:text-base">
              QMS{" "}
              <span className="bg-gradient-to-r from-[#36C5D9] to-[#A78BFA] bg-clip-text text-transparent">
                PULSE
              </span>
            </span>
          </Link>

          <div className="hidden sm:block">
            <RpcStatusButton />
          </div>
        </div>

        {/* Center: Floating Glass Pill Nav */}
        <nav
          aria-label="Landing navigation"
          className="hidden items-center gap-1 rounded-full border border-white/[0.09] bg-[#101729]/85 px-2 py-1 shadow-lg backdrop-blur-md lg:flex"
        >
          {LANDING_ANCHORS.map((item) =>
            item.isRoute ? (
              <Link
                key={item.label}
                href={item.href}
                className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06] hover:text-[#F1F5FC]"
              >
                {item.label}
              </Link>
            ) : (
              <a
                key={item.label}
                href={item.href}
                className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06] hover:text-[#F1F5FC]"
              >
                {item.label}
              </a>
            )
          )}
        </nav>

        {/* Right: Wallet + Launch App CTA */}
        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <WalletControls />
          </div>

          <Button
            asChild
            size="sm"
            className="bg-gradient-to-r from-[#36C5D9] via-[#6D6AF4] to-[#8665F7] font-semibold text-[#F1F5FC] shadow-[0_0_24px_-6px_rgba(134,101,247,0.7)] transition-opacity hover:opacity-95"
          >
            <Link href="/dashboard">
              <span>Launch App</span>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>

          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm lg:hidden" />
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 right-0 z-50 flex w-72 flex-col border-l border-white/[0.08] bg-[#0B1120] p-5 shadow-2xl focus:outline-none lg:hidden"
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
                  {LANDING_ANCHORS.map((item) =>
                    item.isRoute ? (
                      <Link
                        key={item.label}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F35] hover:text-[#F1F5FC]"
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <a
                        key={item.label}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F35] hover:text-[#F1F5FC]"
                      >
                        {item.label}
                      </a>
                    )
                  )}
                  <Link
                    href="/pay"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F35] hover:text-[#F1F5FC]"
                  >
                    QMS Pay
                  </Link>
                  <Link
                    href="/intelligence"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F35] hover:text-[#F1F5FC]"
                  >
                    Block Intelligence
                  </Link>
                  <Link
                    href="/activity"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F35] hover:text-[#F1F5FC]"
                  >
                    Activity Center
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
