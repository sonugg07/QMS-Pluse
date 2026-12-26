"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronDown, HelpCircle } from "lucide-react";
import { FEATURE_GUIDES, type FeatureGuideId } from "@/config/help-content";
import { cn } from "@/lib/utils";
import { QmsAccordion, type AccordionEntry } from "./accordion";

interface HowItWorksSectionProps {
  id?: string;
  compactHeader?: boolean;
  defaultOpenId?: FeatureGuideId | null;
  showFeatureFaqs?: boolean;
  variant?: "dark" | "light";
  layout?: "accordion" | "split" | "tabs";
}

export function HowItWorksSection({
  id = "how-it-works",
  compactHeader = false,
  defaultOpenId = "pay",
  showFeatureFaqs = false,
  variant = "dark",
  layout = "tabs",
}: HowItWorksSectionProps) {
  const [selectedId, setSelectedId] = useState<FeatureGuideId>(
    defaultOpenId ?? FEATURE_GUIDES[0]!.id
  );
  const [faqsOpen, setFaqsOpen] = useState(false);
  const isLight = variant === "light";

  const activeGuide =
    FEATURE_GUIDES.find((g) => g.id === selectedId) ?? FEATURE_GUIDES[0]!;

  function renderCompactDetail(guide: (typeof FEATURE_GUIDES)[number]) {
    return (
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Left summary: What & Why */}
          <div className="space-y-3 lg:col-span-5">
            <div
              className={cn(
                "rounded-xl border p-3.5",
                isLight
                  ? "border-slate-200/80 bg-[#F8FAFF]"
                  : "border-white/[0.07] bg-[#090E1B]/70"
              )}
            >
              <p
                className={cn(
                  "text-[10px] font-semibold uppercase tracking-wider",
                  isLight ? "text-[#0D58F2]" : "text-[#36C5D9]"
                )}
              >
                What It Does
              </p>
              <p
                className={cn(
                  "mt-1 text-xs leading-relaxed",
                  isLight ? "text-slate-600" : "text-[#CBD5E1]"
                )}
              >
                {guide.whatItDoes}
              </p>
            </div>

            <div
              className={cn(
                "rounded-xl border p-3.5",
                isLight
                  ? "border-slate-200/80 bg-[#F8FAFF]"
                  : "border-white/[0.07] bg-[#090E1B]/70"
              )}
            >
              <p
                className={cn(
                  "text-[10px] font-semibold uppercase tracking-wider",
                  isLight ? "text-[#6D5DF6]" : "text-[#A78BFA]"
                )}
              >
                Why You Need It
              </p>
              <p
                className={cn(
                  "mt-1 text-xs leading-relaxed",
                  isLight ? "text-slate-600" : "text-[#CBD5E1]"
                )}
              >
                {guide.whyYouNeedIt}
              </p>
            </div>
          </div>

          {/* Right summary: Step-by-step */}
          <div
            className={cn(
              "flex flex-col justify-between rounded-xl border p-4 lg:col-span-7",
              isLight
                ? "border-slate-200/80 bg-[#F8FAFF]"
                : "border-white/[0.07] bg-[#090E1B]/70"
            )}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  className={cn(
                    "text-[10px] font-semibold uppercase tracking-wider",
                    isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
                  )}
                >
                  Step-by-Step Usage
                </p>
                <Link
                  href={guide.routeHref}
                  className={cn(
                    "inline-flex items-center gap-1 text-xs font-semibold",
                    isLight
                      ? "text-[#0D58F2] hover:text-[#6D5DF6]"
                      : "text-[#36C5D9] hover:text-[#A78BFA]"
                  )}
                >
                  <span>{guide.routeLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <ol className="mt-2.5 space-y-2">
                {guide.steps.map((step, index) => (
                  <li key={index} className="flex items-start gap-2 text-xs">
                    <span
                      className={cn(
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border font-mono text-[9px] font-semibold",
                        isLight
                          ? "border-[#0D58F2]/25 bg-[#0D58F2]/10 text-[#0D58F2]"
                          : "border-[#36C5D9]/35 bg-[#36C5D9]/15 text-[#36C5D9]"
                      )}
                    >
                      {index + 1}
                    </span>
                    <span
                      className={cn(
                        "leading-relaxed",
                        isLight ? "text-slate-700" : "text-[#E2E8F0]"
                      )}
                    >
                      {step}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {showFeatureFaqs && guide.featureFaqs.length > 0 ? (
              <div
                className={cn(
                  "mt-3.5 border-t pt-2.5",
                  isLight ? "border-slate-200/80" : "border-white/[0.06]"
                )}
              >
                <button
                  type="button"
                  onClick={() => setFaqsOpen((prev) => !prev)}
                  className={cn(
                    "flex w-full items-center justify-between text-xs font-semibold",
                    isLight ? "text-[#6D5DF6]" : "text-[#A78BFA]"
                  )}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Feature Questions ({guide.featureFaqs.length})
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 transition-transform",
                      faqsOpen && "rotate-180"
                    )}
                    aria-hidden="true"
                  />
                </button>

                {faqsOpen ? (
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {guide.featureFaqs.map((faq) => (
                      <div
                        key={faq.id}
                        className={cn(
                          "rounded-lg border p-2.5 text-[11px]",
                          isLight
                            ? "border-slate-200 bg-white"
                            : "border-white/[0.08] bg-[#101729]"
                        )}
                      >
                        <p
                          className={cn(
                            "font-semibold",
                            isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
                          )}
                        >
                          {faq.question}
                        </p>
                        <p
                          className={cn(
                            "mt-1 leading-relaxed",
                            isLight ? "text-slate-600" : "text-[#94A3B8]"
                          )}
                        >
                          {faq.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const entries: AccordionEntry[] = FEATURE_GUIDES.map((guide) => ({
    id: guide.id,
    title: guide.title,
    badge: guide.badge,
    eyebrow: guide.summary,
    content: renderCompactDetail(guide),
  }));

  return (
    <section id={id} className="w-full scroll-mt-20">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div
            className={cn(
              "inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider",
              isLight ? "text-[#0D58F2]" : "text-[#36C5D9]"
            )}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>How It Works</span>
          </div>
          <h2
            className={cn(
              "mt-1 font-bold tracking-tight",
              compactHeader ? "text-lg sm:text-xl" : "text-2xl sm:text-3xl",
              isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
            )}
          >
            Every QMS Pulse feature, explained clearly
          </h2>
        </div>

        {!compactHeader ? (
          <Link
            href="/help"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              isLight
                ? "border-slate-200 bg-white text-[#0D58F2] hover:border-[#0D58F2]/40 hover:text-[#6D5DF6]"
                : "border-white/10 bg-[#101729] text-[#36C5D9] hover:text-[#A78BFA]"
            )}
          >
            <span>Open Full Help Center</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {layout === "accordion" ? (
        <QmsAccordion
          items={entries}
          defaultOpenId={defaultOpenId}
          variant={variant}
          compact
        />
      ) : (
        <div
          className={cn(
            "rounded-2xl border p-4 sm:p-5",
            isLight
              ? "qms-bento-light border-slate-200/90"
              : "qms-glass border-white/[0.08]"
          )}
        >
          {/* Compact Horizontal 7-Tab Selector */}
          <div
            role="tablist"
            aria-label="Select QMS Pulse feature guide"
            className="mb-4 flex flex-wrap gap-1.5 border-b border-slate-200/75 pb-3"
          >
            {FEATURE_GUIDES.map((guide) => {
              const isSelected = guide.id === activeGuide.id;
              return (
                <button
                  key={guide.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setSelectedId(guide.id);
                    setFaqsOpen(false);
                  }}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
                    isLight
                      ? isSelected
                        ? "border-transparent bg-gradient-to-r from-[#0D58F2] to-[#6D5DF6] text-white shadow-xs"
                        : "border-slate-200 bg-[#F8FAFF] text-slate-600 hover:border-[#0D58F2]/35 hover:text-[#0F172A]"
                      : isSelected
                        ? "border-[#6D5DF6] bg-[#6D5DF6] text-white"
                        : "border-white/[0.08] bg-[#101729] text-[#CBD5E1] hover:text-white"
                  )}
                >
                  {guide.title}
                </button>
              );
            })}
          </div>

          {renderCompactDetail(activeGuide)}
        </div>
      )}
    </section>
  );
}
