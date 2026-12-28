"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileText, Lock, Send, Wallet } from "lucide-react";
import { QMS_TESTNET } from "@/config/network";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SendQmsTab } from "@/components/pay/send-qms-tab";
import { ReceiveQmsTab } from "@/components/pay/receive-qms-tab";
import { EncryptedMemoTab } from "@/components/pay/encrypted-memo-tab";
import { PrivateInvoicesTab } from "@/components/pay/private-invoices-tab";
import { FeatureHelpStrip } from "@/components/help/feature-help-strip";

type PayTabValue = "send" | "receive" | "memo" | "invoices";

function PayWorkspaceInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const invoiceParam = searchParams.get("invoice") ?? undefined;
  const memoIdParam = searchParams.get("memoId") ?? undefined;
  const contractParam = searchParams.get("contract") ?? undefined;
  const toParam = searchParams.get("to") ?? "";
  const amountParam = searchParams.get("amount") ?? "";
  const noteParam = searchParams.get("note") ?? "";

  const resolvedInitialTab: PayTabValue =
    tabParam === "receive" ||
    tabParam === "memo" ||
    tabParam === "invoices" ||
    tabParam === "send"
      ? tabParam
      : invoiceParam
        ? "invoices"
        : memoIdParam
          ? "memo"
          : "send";

  const [activeTab, setActiveTab] = useState<PayTabValue>(resolvedInitialTab);

  useEffect(() => {
    setActiveTab(resolvedInitialTab);
  }, [resolvedInitialTab]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
            QMS Pay
          </h2>
          <p className="text-sm text-slate-600">
            Send and receive native {QMS_TESTNET.nativeCurrency.symbol}, attach
            client-side encrypted memos, and manage private invoices.
          </p>
        </div>
        <Badge variant="cyan" className="w-fit font-mono text-[11px]">
          {QMS_TESTNET.name} · {QMS_TESTNET.chainId}
        </Badge>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as PayTabValue)}
        className="w-full"
      >
        <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
          <TabsTrigger value="send" className="gap-2">
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Send QMS</span>
          </TabsTrigger>
          <TabsTrigger value="receive" className="gap-2">
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Receive</span>
          </TabsTrigger>
          <TabsTrigger value="memo" className="gap-2">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Encrypted Memo</span>
          </TabsTrigger>
          <TabsTrigger value="invoices" className="gap-2">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Private Invoices</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="send">
          <SendQmsTab
            initialTo={toParam}
            initialAmount={amountParam}
            initialNote={noteParam}
          />
        </TabsContent>

        <TabsContent value="receive">
          <ReceiveQmsTab />
        </TabsContent>

        <TabsContent value="memo">
          <EncryptedMemoTab
            initialMemoId={memoIdParam}
            initialContractAddress={contractParam}
          />
        </TabsContent>

        <TabsContent value="invoices">
          <PrivateInvoicesTab selectedInvoiceId={invoiceParam} />
        </TabsContent>
      </Tabs>

      <FeatureHelpStrip
        featureIds={["pay", "quantum-privacy"]}
        heading="QMS Pay & Quantum + Privacy Guide"
      />
    </div>
  );
}

export default function PayPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading QMS Pay…
        </div>
      }
    >
      <PayWorkspaceInner />
    </Suspense>
  );
}
