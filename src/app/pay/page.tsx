"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link2, QrCode, Send, Users } from "lucide-react";
import { QMS_TESTNET } from "@/config/network";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SendQmsTab } from "@/components/pay/send-qms-tab";
import { ReceiveQmsTab } from "@/components/pay/receive-qms-tab";
import { PaymentLinksTab } from "@/components/pay/payment-links-tab";
import { GroupSplitTab } from "@/components/pay/group-split-tab";

type PayTabValue = "send" | "receive" | "links" | "split";

function PayWorkspaceInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const requestParam = searchParams.get("request") ?? undefined;
  const splitParam = searchParams.get("split") ?? undefined;
  const toParam = searchParams.get("to") ?? "";
  const amountParam = searchParams.get("amount") ?? "";
  const noteParam = searchParams.get("note") ?? "";

  const resolvedInitialTab: PayTabValue =
    tabParam === "receive" ||
    tabParam === "links" ||
    tabParam === "split" ||
    tabParam === "send"
      ? tabParam
      : requestParam
        ? "links"
        : splitParam
          ? "split"
          : "send";

  const [activeTab, setActiveTab] = useState<PayTabValue>(resolvedInitialTab);

  useEffect(() => {
    setActiveTab(resolvedInitialTab);
  }, [resolvedInitialTab]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            QMS Pay
          </h2>
          <p className="text-sm text-muted-foreground">
            Native {QMS_TESTNET.nativeCurrency.symbol} transfers, QR payment
            requests, shareable links, and Group Split bills.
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
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Receive</span>
          </TabsTrigger>
          <TabsTrigger value="links" className="gap-2">
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Payment Links</span>
          </TabsTrigger>
          <TabsTrigger value="split" className="gap-2">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Group Split</span>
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

        <TabsContent value="links">
          <PaymentLinksTab selectedRequestId={requestParam} />
        </TabsContent>

        <TabsContent value="split">
          <GroupSplitTab selectedSplitId={splitParam} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function PayPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading QMS Pay…
        </div>
      }
    >
      <PayWorkspaceInner />
    </Suspense>
  );
}
