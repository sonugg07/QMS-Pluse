"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, HelpCircle } from "lucide-react";
import { FEATURE_GUIDES, type FeatureGuideId } from "@/config/help-content";
import { cn } from "@/lib/utils";

interface FeatureHelpStripProps {
  featureIds: readonly FeatureGuideId[];
  heading?: string;
}

/**
 * Unobtrusive collapsible in-app guide for the active module.
 * Collapsed by default so core workflows remain uncluttered.
 */
export function FeatureHelpStrip({
  featureIds,
  heading,
}: FeatureHelpStripProps) {
  const [expanded, setExpanded] = useState(false);

  const guides = FEATURE_GUIDES.filter((item) => featureIds.includes(item.id));
  if (guides.length === 0) return null;

  const title = heading ?? `${guides[0]!.title} Guide & FAQs`;

  return (
    <section
      aria-label={title}
      className="rounded-2xl border border-white/[0.08] bg-[#101729]/75"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex flex-1 items-center gap-2.5 text-left focus:outline-none"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#36C5D9]/30 bg-[#36C5D9]/15 text-[#36C5D9]">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#F1F5FC] sm:text-sm">
              {title}
            </p>
            <p className="truncate text-[11px] text-[#94A3B8]">
              {expanded
                ? "Hide step-by-step usage and feature FAQs"
                : "Click to expand step-by-step instructions and feature-specific FAQs"}
            </p>
          </div>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-150",
              expanded && "rotate-180 text-[#36C5D9]"
            )}
            aria-hidden="true"
          />
        </button>

        <Link
          href="/help"
          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#090E1B] px-3 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-[#8665F7]/40 hover:text-[#F1F5FC]"
        >
          <span>Full Help Center</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      {expanded ? (
        <div className="space-y-5 border-t border-white/[0.06] px-4 py-4 sm:px-5">
          {guides.map((guide) => (
            <div key={guide.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F1F5FC]">
                  {guide.title}
                </h3>
                <span className="rounded-full border border-white/10 bg-[#090E1B] px-2.5 py-0.5 font-mono text-[10px] text-[#36C5D9]">
                  {guide.badge}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-white/[0.07] bg-[#090E1B]/70 p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#36C5D9]">
                    What It Does
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">
                    {guide.whatItDoes}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#090E1B]/70 p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                    Why You Need It
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">
                    {guide.whyYouNeedIt}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#090E1B]/70 p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F1F5FC]">
                  How To Use It Step By Step
                </p>
                <ol className="mt-2 space-y-1.5">
                  {guide.steps.map((step, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs leading-relaxed text-[#E2E8F0]"
                    >
                      <span className="mt-0.5 font-mono text-[11px] font-semibold text-[#36C5D9]">
                        {idx + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {guide.featureFaqs.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {guide.featureFaqs.map((faq) => (
                    <div
                      key={faq.id}
                      className="rounded-xl border border-[#8665F7]/20 bg-[#090E1B]/60 p-3.5"
                    >
                      <p className="text-xs font-semibold text-[#F1F5FC]">
                        {faq.question}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                        {faq.answer}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
