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
  className?: string;
}

export function QmsAccordion({
  items,
  defaultOpenId = null,
  allowMultiple = false,
  variant = "dark",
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
    <div className={cn("space-y-2.5", className)}>
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const panelId = `accordion-panel-${item.id}`;
        const buttonId = `accordion-trigger-${item.id}`;

        return (
          <div
            key={item.id}
            className={cn(
              "rounded-2xl border transition-all duration-150",
              isLight
                ? isOpen
                  ? "border-[#0D58F2]/35 bg-white shadow-[0_12px_30px_-14px_rgba(13,88,242,0.18)]"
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
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D58F2]"
            >
              <div className="min-w-0 flex-1 space-y-1">
                {item.badge ? (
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
                    "text-sm font-semibold sm:text-[15px]",
                    isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
                  )}
                >
                  {item.title}
                </p>

                {item.eyebrow ? (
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

              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-transform duration-150",
                  isLight
                    ? isOpen
                      ? "rotate-180 border-[#0D58F2]/35 bg-[#0D58F2]/10 text-[#0D58F2]"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                    : isOpen
                      ? "rotate-180 border-[#6D5DF6]/45 bg-[#090E1B] text-[#36C5D9]"
                      : "border-white/10 bg-[#090E1B] text-[#94A3B8]"
                )}
              >
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>

            {isOpen ? (
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className={cn(
                  "border-t px-5 pb-5 pt-4 text-xs leading-relaxed sm:text-sm",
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
