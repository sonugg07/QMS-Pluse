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
  className?: string;
}

export function QmsAccordion({
  items,
  defaultOpenId = null,
  allowMultiple = false,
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
              "rounded-2xl border transition-colors duration-150",
              isOpen
                ? "border-[#8665F7]/40 bg-[#151F35]/85"
                : "border-white/[0.08] bg-[#101729]/85 hover:border-white/[0.15]"
            )}
          >
            <button
              id={buttonId}
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => toggleItem(item.id)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36C5D9]"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {item.eyebrow ? (
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#36C5D9]">
                      {item.eyebrow}
                    </span>
                  ) : null}
                  {item.badge ? (
                    <span className="rounded-full border border-white/10 bg-[#090E1B] px-2.5 py-0.5 text-[10px] font-medium text-[#CBD5E1]">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <p className="text-sm font-semibold text-[#F1F5FC] sm:text-[15px]">
                  {item.title}
                </p>
              </div>

              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#090E1B] text-[#94A3B8] transition-transform duration-150",
                  isOpen && "rotate-180 border-[#8665F7]/40 text-[#36C5D9]"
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
                className="border-t border-white/[0.06] px-5 pb-5 pt-4 text-xs leading-relaxed text-[#CBD5E1] sm:text-sm"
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
