"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { PRIMARY_NAV_ITEMS } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { NavIcon } from "./nav-icon";
import { SidebarNav } from "./sidebar-nav";

interface MobileDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileDrawer({ open, onOpenChange }: MobileDrawerProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-sm lg:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          className="qms-adaptive-surface fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-white shadow-2xl focus:outline-none dark:border-r dark:border-[#24345C] dark:bg-[#0F172A] dark:text-[#F1F5FC] lg:hidden"
        >
          <Dialog.Title className="sr-only">QMS Pulse Navigation</Dialog.Title>
          <div className="absolute right-2.5 top-3.5 z-10">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onOpenChange(false)}
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <SidebarNav onNavigate={() => onOpenChange(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const MOBILE_BOTTOM_ITEMS = PRIMARY_NAV_ITEMS.filter((item) =>
  ["overview", "pay", "strategy", "governance", "intelligence"].includes(item.id)
);

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-[#24345C] dark:bg-[#0F172A]/95 lg:hidden"
    >
      <div className="grid grid-cols-5">
        {MOBILE_BOTTOM_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                isActive
                  ? "text-[#0D58F2] dark:text-[#67E8F9]"
                  : "text-slate-500 hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
              )}
            >
              <NavIcon icon={item.icon} className="h-4 w-4" />
              <span className="truncate">{item.shortLabel}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
