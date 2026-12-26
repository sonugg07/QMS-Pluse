"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, ChevronRight, HelpCircle } from "lucide-react";
import { FEATURE_GUIDES, type FeatureGuideId } from "@/config/help-content";
import { cn } from "@/lib/utils";
import { QmsAccordion, type AccordionEntry } from "./accordion";

interface HowItWorksSectionProps {
  id?: string;
  compactHeader?: boolean;
  defaultOpenId?: FeatureGuideId | null;
  showFeatureFaqs?: boolean;
  variant?: "dark" | "light";
  layout?: "accordion" | "split";
}

export function HowItWorksSection({
  id = "how-it-works",
  compactHeader = false,
  defaultOpenId = "pay",
  showFeatureFaqs = false,
  variant = "dark",
  layout = "accordion",
}: HowItWorksSectionProps) {
  const [selectedId, setSelectedId] = useState<FeatureGuideId>(
    defaultOpenId ?? FEATURE_GUIDES[0]!.id
  );
  const isLight = variant === "light";

  const activeGuide =
    FEATURE_GUIDES.find((g) => g.id === selectedId) ?? FEATURE_GUIDES[0]!;

  function renderGuideDetail(guide: (typeof FEATURE_GUIDES)[number]) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div
            className={cn(
              "rounded-xl border p-4",
              isLight
                ? "border-slate-200/80 bg-[#F8FAFF]"
                : "border-white/[0.07] bg-[#090E1B]/70"
            )}
          >
            <p
              className={cn(
                "text-[11px] font-semibold uppercase tracking-wider",
                isLight ? "text-[#0D58F2]" : "text-[#36C5D9]"
              )}
            >
              1. What It Does
            </p>
            <p
              className={cn(
                "mt-2 text-xs leading-relaxed sm:text-sm",
                isLight ? "text-slate-600" : "text-[#CBD5E1]"
              )}
            >
              {guide.whatItDoes}
            </p>
          </div>

          <div
            className={cn(
              "rounded-xl border p-4",
              isLight
                ? "border-slate-200/80 bg-[#F8FAFF]"
                : "border-white/[0.07] bg-[#090E1B]/70"
            )}
          >
            <p
              className={cn(
                "text-[11px] font-semibold uppercase tracking-wider",
                isLight ? "text-[#6D5DF6]" : "text-[#A78BFA]"
              )}
            >
              2. Why You Need It
            </p>
            <p
              className={cn(
                "mt-2 text-xs leading-relaxed sm:text-sm",
                isLight ? "text-slate-600" : "text-[#CBD5E1]"
              )}
            >
              {guide.whyYouNeedIt}
            </p>
          </div>
        </div>

        <div
          className={cn(
            "rounded-xl border p-4",
            isLight
              ? "border-slate-200/80 bg-[#F8FAFF]"
              : "border-white/[0.07] bg-[#090E1B]/70"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              className={cn(
                "text-[11px] font-semibold uppercase tracking-wider",
                isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
              )}
            >
              3. How To Use It Step By Step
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

          <ol className="mt-3 space-y-2.5">
            {guide.steps.map((step, index) => (
              <li key={index} className="flex items-start gap-2.5 text-xs sm:text-sm">
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-semibold",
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
              "space-y-2 rounded-xl border p-4",
              isLight
                ? "border-[#6D5DF6]/20 bg-[#6D5DF6]/[0.04]"
                : "border-[#8665F7]/25 bg-[#101729]/80"
            )}
          >
            <p
              className={cn(
                "flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider",
                isLight ? "text-[#6D5DF6]" : "text-[#A78BFA]"
              )}
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Feature Questions</span>
            </p>
            <div
              className={cn(
                "divide-y",
                isLight ? "divide-slate-200/70" : "divide-white/[0.06]"
              )}
            >
              {guide.featureFaqs.map((faq) => (
                <div key={faq.id} className="py-2.5 first:pt-1 last:pb-0">
                  <p
                    className={cn(
                      "flex items-start gap-2 text-xs font-semibold",
                      isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
                    )}
                  >
                    <CheckCircle2
                      className={cn(
                        "mt-0.5 h-3.5 w-3.5 shrink-0",
                        isLight ? "text-[#0D58F2]" : "text-[#36C5D9]"
                      )}
                      aria-hidden="true"
                    />
                    <span>{faq.question}</span>
                  </p>
                  <p
                    className={cn(
                      "mt-1 pl-5 text-xs leading-relaxed",
                      isLight ? "text-slate-600" : "text-[#94A3B8]"
                    )}
                  >
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const entries: AccordionEntry[] = FEATURE_GUIDES.map((guide) => ({
    id: guide.id,
    title: guide.title,
    badge: guide.badge,
    eyebrow: guide.summary,
    content: renderGuideDetail(guide),
  }));

  return (
    <section id={id} className="w-full scroll-mt-20">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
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
              compactHeader
                ? "text-lg sm:text-xl"
                : "text-2xl sm:text-3xl",
              isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
            )}
          >
            Every QMS Pulse feature, explained clearly
          </h2>
          <p
            className={cn(
              "mt-1 max-w-2xl text-xs leading-relaxed sm:text-sm",
              isLight ? "text-slate-600" : "text-[#94A3B8]"
            )}
          >
            Select any module below to see what it does, why it matters, and exact
            steps using live QMS Testnet tools.
          </p>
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

      {layout === "split" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left selector list */}
          <div className="space-y-2 lg:col-span-4">
            {FEATURE_GUIDES.map((guide) => {
              const isSelected = guide.id === activeGuide.id;
              return (
                <button
                  key={guide.id}
                  type="button"
                  onClick={() => setSelectedId(guide.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all",
                    isLight
                      ? isSelected
                        ? "border-[#0D58F2]/40 bg-gradient-to-r from-[#0D58F2] to-[#6D5DF6] text-white shadow-md"
                        : "border-slate-200/90 bg-white text-[#0F172A] hover:border-[#0D58F2]/30"
                      : isSelected
                        ? "border-[#6D5DF6]/45 bg-[#151F35] text-[#F1F5FC]"
                        : "border-white/[0.08] bg-[#101729] text-[#CBD5E1] hover:border-white/15"
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {guide.title}
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 truncate text-[11px]",
                        isLight
                          ? isSelected
                            ? "text-white/80"
                            : "text-slate-500"
                          : "text-[#94A3B8]"
                      )}
                    >
                      {guide.badge}
                    </p>
                  </div>
                  <ChevronRight
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isLight
                        ? isSelected
                          ? "text-white"
                          : "text-slate-400"
                        : "text-[#94A3B8]"
                    )}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          {/* Right active step-by-step detail card */}
          <div
            className={cn(
              "rounded-3xl border p-5 sm:p-6 lg:col-span-8",
              isLight
                ? "qms-bento-light border-slate-200/90"
                : "qms-glass border-white/[0.08]"
            )}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b pb-4 border-slate-200/70">
              <div>
                <h3
                  className={cn(
                    "text-lg font-bold",
                    isLight ? "text-[#0F172A]" : "text-[#F1F5FC]"
                  )}
                >
                  {activeGuide.title}
                </h3>
                <p
                  className={cn(
                    "mt-0.5 text-xs sm:text-sm",
                    isLight ? "text-slate-600" : "text-[#94A3B8]"
                  )}
                >
                  {activeGuide.summary}
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full border px-3 py-1 font-mono text-[10px] font-semibold",
                  isLight
                    ? "border-slate-200 bg-slate-50 text-[#0D58F2]"
                    : "border-white/10 bg-[#090E1B] text-[#36C5D9]"
                )}
              >
                {activeGuide.badge}
              </span>
            </div>

            {renderGuideDetail(activeGuide)}
          </div>
        </div>
      ) : (
        <QmsAccordion
          items={entries}
          defaultOpenId={defaultOpenId}
          variant={variant}
        />
      )}
    </section>
  );
}
