"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AccordionEntry {
  readonly id: string;
  readonly title: string;
  readonly eyebrow?: string;
  readonly badge?: string;
  readonly content: React.ReactNode;
}

interface QmsAccordionProps {
  items: readonly AccordionEntry[];
  defaultOpenId?: string | null;
  allowMultiple?: boolean;
  variant?: "dark" | "light";
  columns?: 1 | 2;
  compact?: boolean;
  className?: string;
}

export function QmsAccordion({
  items,
  defaultOpenId = null,
  allowMultiple = false,
  variant = "dark",
  columns = 1,
  compact = false,
  className,
}: QmsAccordionProps) {
  const [openIds, setOpenIds] = useState<string[]>(() =>
    defaultOpenId ? [defaultOpenId] : []
  );

  function toggleItem(id: string) {
    setOpenIds((prev) => {
      const isOpen = prev.includes(id);
      if (isOpen) {
        return prev.filter((item) => item !== id);
      }
      return allowMultiple ? [...prev, id] : [id];
    });
  }

  const isLight = variant === "light";

  return (
    <div
      className={cn(
        columns === 2
          ? "grid grid-cols-1 items-start gap-2.5 md:grid-cols-2"
          : "space-y-2.5",
        className
      )}
    >
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const panelId = `accordion-panel-${item.id}`;
        const buttonId = `accordion-trigger-${item.id}`;

        return (
          <div
            key={item.id}
            className={cn(
              "rounded-xl border transition-all duration-150",
              isLight
                ? isOpen
                  ? "border-[#0D58F2]/35 bg-white shadow-[0_10px_24px_-14px_rgba(13,88,242,0.18)]"
                  : "border-slate-200/90 bg-white/95 hover:border-[#0D58F2]/30 hover:bg-white"
                : isOpen
                  ? "border-[#6D5DF6]/45 bg-[#151F35]/90"
                  : "border-white/[0.08] bg-[#101729]/85 hover:border-white/[0.15]"
            )}
          >
            <button
              id={buttonId}
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => toggleItem(item.id)}
              className={cn(
                "flex w-full items-center justify-between gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D58F2]",
                compact ? "px-4 py-3" : "px-5 py-4"
              )}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                {!compact && item.badge ? (
                  <span
                    className={cn(
                      "inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                      isLight
                        ? "border-slate-200 bg-slate-50 text-[#0D58F2]"
                        : "border-white/10 bg-[#090E1B] text-[#36C5D9]"
                    )}
                  >
                    {item.badge}
                  </span>
                ) : null}

                <p
                  className={cn(
                    "font-semibold",
                    compact ? "text-xs sm:text-[13px]" : "text-sm sm:text-[15px]",
                    isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
                  )}
                >
                  {item.title}
                </p>

                {!compact && item.eyebrow ? (
                  <p
                    className={cn(
                      "text-xs leading-relaxed",
                      isLight ? "text-slate-500" : "text-[#94A3B8]"
                    )}
                  >
                    {item.eyebrow}
                  </p>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {compact && item.badge ? (
                  <span
                    className={cn(
                      "hidden rounded-full border px-2 py-0.5 text-[10px] font-medium sm:inline-block",
                      isLight
                        ? "border-slate-200 bg-slate-50 text-slate-500"
                        : "border-white/10 bg-[#090E1B] text-[#94A3B8]"
                    )}
                  >
                    {item.badge}
                  </span>
                ) : null}
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-transform duration-150",
                    isLight
                      ? isOpen
                        ? "rotate-180 border-[#0D58F2]/35 bg-[#0D58F2]/10 text-[#0D58F2]"
                        : "border-slate-200 bg-slate-50 text-slate-500"
                      : isOpen
                        ? "rotate-180 border-[#6D5DF6]/45 bg-[#090E1B] text-[#36C5D9]"
                        : "border-white/10 bg-[#090E1B] text-[#94A3B8]"
                  )}
                >
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
            </button>

            {isOpen ? (
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className={cn(
                  "border-t text-xs leading-relaxed",
                  compact ? "px-4 pb-3.5 pt-2.5" : "px-5 pb-5 pt-4 sm:text-sm",
                  isLight
                    ? "border-slate-100 text-slate-600"
                    : "border-white/[0.06] text-[#CBD5E1]"
                )}
              >
                {item.content}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
