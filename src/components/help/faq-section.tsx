"use client";

import { useMemo, useState } from "react";
import { HelpCircle } from "lucide-react";
import { GENERAL_FAQS } from "@/config/help-content";
import { cn } from "@/lib/utils";
import { QmsAccordion, type AccordionEntry } from "./accordion";

interface FaqSectionProps {
  id?: string;
  compactHeader?: boolean;
  showCategoryFilter?: boolean;
  variant?: "dark" | "light";
  layout?: "stacked" | "split";
}

export function FaqSection({
  id = "faq",
  compactHeader = false,
  showCategoryFilter = false,
  variant = "dark",
  layout = "stacked",
}: FaqSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const isLight = variant === "light";

  const categories = useMemo(
    () => [
      "All",
      ...Array.from(new Set(GENERAL_FAQS.map((item) => item.category))),
    ],
    []
  );

  const visibleFaqs = useMemo(() => {
    if (selectedCategory === "All") return GENERAL_FAQS;
    return GENERAL_FAQS.filter((item) => item.category === selectedCategory);
  }, [selectedCategory]);

  const entries: AccordionEntry[] = visibleFaqs.map((faq) => ({
    id: faq.id,
    title: faq.question,
    badge: faq.category,
    content: (
      <p
        className={cn(
          "text-xs leading-relaxed sm:text-sm",
          isLight ? "text-slate-600" : "text-[#CBD5E1]"
        )}
      >
        {faq.answer}
      </p>
    ),
  }));

  const headerBlock = (
    <div>
      <div
        className={cn(
          "inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider",
          isLight ? "text-[#6D5DF6]" : "text-[#A78BFA]"
        )}
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>FAQ</span>
      </div>
      <h2
        className={cn(
          "mt-1 font-bold tracking-tight",
          compactHeader ? "text-lg sm:text-xl" : "text-2xl sm:text-3xl",
          isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
        )}
      >
        Frequently asked questions
      </h2>
      <p
        className={cn(
          "mt-1.5 text-xs leading-relaxed sm:text-sm",
          isLight ? "text-slate-600" : "text-[#94A3B8]"
        )}
      >
        Clear answers about wallets, payments, privacy encryption, lock
        strategies, governance voting, and live QMS Testnet telemetry.
      </p>
    </div>
  );

  const filterBar = showCategoryFilter ? (
    <div
      className="flex flex-wrap gap-1.5"
      role="group"
      aria-label="Filter FAQ category"
    >
      {categories.map((cat) => (
        <button
          key={cat}
          type="button"
          onClick={() => setSelectedCategory(cat)}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
            isLight
              ? selectedCategory === cat
                ? "border-[#0D58F2] bg-[#0D58F2] text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-[#0D58F2]/35 hover:text-[#0F172A]"
              : selectedCategory === cat
                ? "border-[#8665F7] bg-[#8665F7]/20 text-[#F1F5FC]"
                : "border-white/[0.08] bg-[#101729] text-[#94A3B8] hover:text-[#F1F5FC]"
          )}
        >
          {cat}
        </button>
      ))}
    </div>
  ) : null;

  if (layout === "split") {
    return (
      <section id={id} className="w-full scroll-mt-20">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-4">
            {headerBlock}
            {filterBar}
          </div>
          <div className="lg:col-span-8">
            <QmsAccordion
              items={entries}
              defaultOpenId="what-is-qms-pulse"
              variant={variant}
            />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id={id} className="w-full scroll-mt-20">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">{headerBlock}</div>
        {filterBar}
      </div>

      <QmsAccordion
        items={entries}
        defaultOpenId="what-is-qms-pulse"
        variant={variant}
      />
    </section>
  );
}
