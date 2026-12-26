import Link from "next/link";
import { ArrowRight, HelpCircle, ShieldCheck } from "lucide-react";
import { QMS_TESTNET } from "@/config/network";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FaqSection } from "@/components/help/faq-section";
import { HowItWorksSection } from "@/components/help/how-it-works-section";

export default function HelpCenterPage() {
  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#36C5D9]">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Help Center</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F1F5FC]">
            Help &amp; How QMS Pulse Works
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#94A3B8]">
            Step-by-step usage guides and feature FAQs built directly around
            what is live in QMS Pulse on {QMS_TESTNET.name}.
          </p>
        </div>

        <Badge variant="cyan" className="w-fit font-mono text-[11px]">
          {QMS_TESTNET.name} · Chain {QMS_TESTNET.chainId}
        </Badge>
      </div>

      {/* Quick Start Summary Bar */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#101729] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#F1F5FC]">
              <ShieldCheck
                className="h-4 w-4 text-[#36C5D9]"
                aria-hidden="true"
              />
              <span>New to QMS Testnet? Three steps to start</span>
            </p>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              1. Connect MetaMask or Rabby from the top bar and switch to Chain{" "}
              <span className="font-mono text-[#CBD5E1]">
                {QMS_TESTNET.chainId}
              </span>
              . 2. Claim testnet QMS from{" "}
              <a
                href={QMS_TESTNET.faucetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#36C5D9] hover:underline"
              >
                the official faucet
              </a>
              . 3. Open QMS Pay, Strategy Lab, Governance, or Block Intelligence.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <Button asChild size="sm" variant="secondary">
              <Link href="/pay">
                <span>Open QMS Pay</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard">Back to Overview</Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Detailed Feature Guides + Feature-Specific FAQs */}
      <HowItWorksSection
        id="app-how-it-works"
        compactHeader
        defaultOpenId="pay"
        showFeatureFaqs
      />

      {/* Filterable General FAQ Accordion */}
      <FaqSection id="app-faq" compactHeader showCategoryFilter />
    </div>
  );
}
