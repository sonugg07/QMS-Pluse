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
}

export function FaqSection({
  id = "faq",
  compactHeader = false,
  showCategoryFilter = false,
}: FaqSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");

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
      <p className="text-xs leading-relaxed text-[#CBD5E1] sm:text-sm">
        {faq.answer}
      </p>
    ),
  }));

  return (
    <section id={id} className="w-full scroll-mt-20">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>FAQ</span>
          </div>
          <h2
            className={
              compactHeader
                ? "mt-1 text-lg font-semibold tracking-tight text-[#F1F5FC]"
                : "mt-1 text-2xl font-bold tracking-tight text-[#F1F5FC] sm:text-3xl"
            }
          >
            Frequently asked questions
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#94A3B8] sm:text-sm">
            Clear answers about wallets, payments, privacy encryption, lock
            strategies, governance voting, and live QMS Testnet telemetry.
          </p>
        </div>

        {showCategoryFilter ? (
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
                  selectedCategory === cat
                    ? "border-[#8665F7] bg-[#8665F7]/20 text-[#F1F5FC]"
                    : "border-white/[0.08] bg-[#101729] text-[#94A3B8] hover:text-[#F1F5FC]"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <QmsAccordion items={entries} defaultOpenId="what-is-qms-pulse" />
    </section>
  );
}
