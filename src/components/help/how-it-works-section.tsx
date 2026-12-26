"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, HelpCircle } from "lucide-react";
import { FEATURE_GUIDES, type FeatureGuideId } from "@/config/help-content";
import { QmsAccordion, type AccordionEntry } from "./accordion";

interface HowItWorksSectionProps {
  id?: string;
  compactHeader?: boolean;
  defaultOpenId?: FeatureGuideId | null;
  showFeatureFaqs?: boolean;
}

export function HowItWorksSection({
  id = "how-it-works",
  compactHeader = false,
  defaultOpenId = "pay",
  showFeatureFaqs = false,
}: HowItWorksSectionProps) {
  const entries: AccordionEntry[] = FEATURE_GUIDES.map((guide) => ({
    id: guide.id,
    title: guide.title,
    badge: guide.badge,
    eyebrow: guide.summary,
    content: (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/[0.07] bg-[#090E1B]/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#36C5D9]">
              1. What It Does
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#CBD5E1] sm:text-sm">
              {guide.whatItDoes}
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#090E1B]/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
              2. Why You Need It
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#CBD5E1] sm:text-sm">
              {guide.whyYouNeedIt}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#090E1B]/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F1F5FC]">
              3. How To Use It Step By Step
            </p>
            <Link
              href={guide.routeHref}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#36C5D9] hover:text-[#A78BFA]"
            >
              <span>{guide.routeLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <ol className="mt-3 space-y-2.5">
            {guide.steps.map((step, index) => (
              <li key={index} className="flex items-start gap-2.5 text-xs sm:text-sm">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#36C5D9]/35 bg-[#36C5D9]/15 font-mono text-[10px] font-semibold text-[#36C5D9]">
                  {index + 1}
                </span>
                <span className="leading-relaxed text-[#E2E8F0]">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        {showFeatureFaqs && guide.featureFaqs.length > 0 ? (
          <div className="space-y-2 rounded-xl border border-[#8665F7]/25 bg-[#101729]/80 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Feature Questions</span>
            </p>
            <div className="divide-y divide-white/[0.06]">
              {guide.featureFaqs.map((faq) => (
                <div key={faq.id} className="py-2.5 first:pt-1 last:pb-0">
                  <p className="flex items-start gap-2 text-xs font-semibold text-[#F1F5FC]">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#36C5D9]"
                      aria-hidden="true"
                    />
                    <span>{faq.question}</span>
                  </p>
                  <p className="mt-1 pl-5 text-xs leading-relaxed text-[#94A3B8]">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    ),
  }));

  return (
    <section id={id} className="w-full scroll-mt-20">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#36C5D9]">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>How It Works</span>
          </div>
          <h2
            className={
              compactHeader
                ? "mt-1 text-lg font-semibold tracking-tight text-[#F1F5FC]"
                : "mt-1 text-2xl font-bold tracking-tight text-[#F1F5FC] sm:text-3xl"
            }
          >
            Every QMS Pulse feature, explained clearly
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#94A3B8] sm:text-sm">
            Expand any module below to see what it does, why it matters, and exact
            steps using live QMS Testnet tools.
          </p>
        </div>

        {!compactHeader ? (
          <Link
            href="/help"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36C5D9] hover:text-[#A78BFA]"
          >
            <span>Open Full Help Center</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      <QmsAccordion items={entries} defaultOpenId={defaultOpenId} />
    </section>
  );
}
