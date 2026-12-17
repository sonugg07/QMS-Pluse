"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface FaqItem {
  readonly question: string;
  readonly answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: "What is QMS Pulse?",
    answer:
      "QMS Pulse is an everyday Web3 application built for the QMS Testnet (Chain ID 19480). It combines native QMS payments, QR & shareable payment links, Group Split bill settlement, real-time WebSocket block intelligence, and a unified activity ledger.",
  },
  {
    question: "How do QMS Pay, Payment Links, and Group Split work?",
    answer:
      "Direct transfers send native QMS via MetaMask or Rabby with balance/gas validation and on-chain receipt verification. Payment Links and Group Splits save bill metadata off-chain (Supabase or local dev store) and update settlement status only after verifying the actual on-chain transaction hash and recipient.",
  },
  {
    question: "Where does Block Intelligence get its live network data?",
    answer:
      "Live block headers stream over wss://rpc.testnet.qms.finance with automatic HTTPS polling and backup RPC failover via https://rpc.testnet.qms.finance. Block rewards, difficulty history, finality status, and 30-day daily transaction charts are fetched from QMS Scan v2 APIs without fabricated metrics.",
  },
  {
    question: "How does persistence and wallet authentication work?",
    answer:
      "Connecting your wallet lets you sign a single-use EIP-191 nonce challenge (with replay protection) to bind persistent payment requests and Group Splits to your wallet address across refreshes and devices.",
  },
  {
    question: "Is QMS Pulse an official QMS product, and do testnet records persist after a reset?",
    answer:
      "QMS Pulse is an independent community application built for QMS Testnet and is not an official QMS product or endorsed by QMS. QMS Testnet may be reset by network operators at any time; on-chain balances and transactions are not guaranteed to survive a reset, and saved app records are clearly labeled separately from on-chain state.",
  },
] as const;

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="mx-auto max-w-3xl space-y-8 py-8">
      <div className="space-y-3 text-center">
        <Badge variant="cyan" className="font-mono text-[11px] uppercase">
          Frequently Asked Questions
        </Badge>
        <h2 className="text-2xl font-bold tracking-tight text-[#F1F5FC] sm:text-3xl">
          Got Questions? We&apos;ve Got Answers.
        </h2>
      </div>

      <div className="space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.question}
              className="qms-glass overflow-hidden rounded-xl border border-white/[0.08] transition-colors hover:border-[#8665F7]/30"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#F1F5FC] transition-colors"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-[#36C5D9] transition-transform duration-200",
                    isOpen ? "rotate-180" : ""
                  )}
                  aria-hidden="true"
                />
              </button>
              {isOpen ? (
                <div className="border-t border-white/[0.06] px-5 py-4 text-xs leading-relaxed text-[#94A3B8]">
                  {item.answer}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
