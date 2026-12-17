"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Send,
} from "lucide-react";
import type { Address } from "viem";
import { useAccount, usePublicClient, useSendTransaction } from "wagmi";
import { getExplorerTxUrl, QMS_TESTNET } from "@/config/network";
import { formatQms, formatRelativeTime } from "@/lib/format";
import { parseQmsAmountWei } from "@/lib/validation";
import { truncateHex } from "@/lib/utils";
import type { PaymentRequestRecord } from "@/lib/persistence";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/dashboard/empty-state";
import { useToast } from "@/components/ui/toast";

interface PaymentLinksTabProps {
  selectedRequestId?: string;
}

export function PaymentLinksTab({ selectedRequestId }: PaymentLinksTabProps) {
  const { address, chainId, isConnected } = useAccount();
  const publicClient = usePublicClient({ chainId: QMS_TESTNET.chainId });
  const { sendTransactionAsync } = useSendTransaction();
  const { authenticatedAddress, authError, signInWithWallet } = useQmsPulse();
  const { pushToast } = useToast();

  const [amountQms, setAmountQms] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [items, setItems] = useState<PaymentRequestRecord[]>([]);
  const [focusedItem, setFocusedItem] = useState<PaymentRequestRecord | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);

  const isSessionReady =
    Boolean(address && authenticatedAddress) &&
    address!.toLowerCase() === authenticatedAddress!.toLowerCase();

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const promises: Promise<void>[] = [];
      if (address) {
        promises.push(
          fetch(`/api/payment-requests?address=${encodeURIComponent(address)}`, {
            cache: "no-store",
          })
            .then((r) => (r.ok ? r.json() : { items: [] }))
            .then((d: { items?: PaymentRequestRecord[] }) => {
              setItems(d.items ?? []);
            })
        );
      } else {
        setItems([]);
      }

      if (selectedRequestId) {
        promises.push(
          fetch(
            `/api/payment-requests/${encodeURIComponent(selectedRequestId)}`,
            { cache: "no-store" }
          )
            .then((r) => (r.ok ? r.json() : { item: null }))
            .then((d: { item?: PaymentRequestRecord | null }) => {
              setFocusedItem(d.item ?? null);
            })
        );
      } else {
        setFocusedItem(null);
      }

      await Promise.all(promises);
    } finally {
      setLoading(false);
    }
  }, [address, selectedRequestId]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function handleCreateLink(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!isConnected || !address) {
      setErrorMsg("Connect your wallet first.");
      return;
    }

    try {
      parseQmsAmountWei(amountQms);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid amount.");
      return;
    }

    setCreating(true);
    try {
      if (!isSessionReady) {
        const signed = await signInWithWallet();
        if (!signed) {
          throw new Error("Wallet signature verification is required.");
        }
      }

      const res = await fetch("/api/payment-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientAddress: address,
          amountQms: amountQms.trim(),
          description: description.trim(),
        }),
      });

      const data = (await res.json()) as {
        item?: PaymentRequestRecord;
        error?: string;
      };
      if (!res.ok || !data.item) {
        throw new Error(data.error || "Failed to create payment link.");
      }

      setAmountQms("");
      setDescription("");
      pushToast({
        title: "Payment link created",
        description: "Saved to your persistent wallet records.",
        variant: "success",
      });
      await loadRequests();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to create payment link.";
      setErrorMsg(msg);
      pushToast({ title: "Creation failed", description: msg, variant: "error" });
    } finally {
      setCreating(false);
    }
  }

  async function handlePayRequest(req: PaymentRequestRecord) {
    setErrorMsg(null);
    if (!isConnected || !address) {
      setErrorMsg("Connect your wallet to pay this request.");
      return;
    }
    if (chainId !== QMS_TESTNET.chainId) {
      setErrorMsg(`Switch to ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}) first.`);
      return;
    }
    if (req.status === "paid") {
      setErrorMsg("This payment request is already settled.");
      return;
    }

    const remaining = BigInt(req.amount_wei) - BigInt(req.received_wei);
    if (remaining <= 0n) {
      setErrorMsg("No remaining balance on this request.");
      return;
    }

    setSettlingId(req.id);
    try {
      const txHash = await sendTransactionAsync({
        to: req.recipient_address as Address,
        value: remaining,
        chainId: QMS_TESTNET.chainId,
      });

      if (publicClient) {
        await publicClient.waitForTransactionReceipt({ hash: txHash });
      }

      const verifyRes = await fetch(
        `/api/payment-requests/${encodeURIComponent(req.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ txHash }),
        }
      );
      const verifyData = (await verifyRes.json()) as { error?: string };
      if (!verifyRes.ok) {
        throw new Error(
          verifyData.error || "On-chain verification failed after sending."
        );
      }

      pushToast({
        title: "Payment verified on-chain",
        description: "Payment request updated from QMS Testnet receipt.",
        variant: "success",
      });
      await loadRequests();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Payment failed or cancelled.";
      setErrorMsg(msg);
      pushToast({ title: "Payment error", description: msg, variant: "error" });
    } finally {
      setSettlingId(null);
    }
  }

  function buildShareUrl(id: string): string {
    if (typeof window === "undefined") return `/pay?tab=links&request=${id}`;
    return `${window.location.origin}/pay?tab=links&request=${id}`;
  }

  async function copyLink(id: string) {
    await navigator.clipboard.writeText(buildShareUrl(id));
    setCopiedId(id);
    pushToast({ title: "Payment request link copied", variant: "info" });
    setTimeout(() => setCopiedId(null), 1800);
  }

  const combinedItems = focusedItem
    ? [focusedItem, ...items.filter((i) => i.id !== focusedItem.id)]
    : items;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Generate Payment Link</CardTitle>
          <CardDescription>
            Create a persistent QMS payment request link with on-chain settlement
            verification and duplicate payment protection.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreateLink}
            className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_1fr_auto]"
          >
            <Input
              inputMode="decimal"
              value={amountQms}
              onChange={(e) => setAmountQms(e.target.value)}
              placeholder="Amount (QMS)"
              aria-label="Requested QMS amount"
              className="font-mono text-xs"
            />
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={240}
              placeholder="Description (e.g. Design invoice #4)"
              aria-label="Payment request description"
              className="text-xs"
            />
            <Button type="submit" disabled={creating || !isConnected}>
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creating…</span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" />
                  <span>Create Link</span>
                </>
              )}
            </Button>
          </form>

          {errorMsg || authError ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg ?? authError}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {focusedItem ? "Payment Request Details" : "Your Payment Requests"}
          </CardTitle>
          <CardDescription>
            Balances update only after verified on-chain QMS Testnet receipts.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading && combinedItems.length === 0 ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : combinedItems.length === 0 ? (
            <EmptyState
              icon={<Link2 className="h-5 w-5" aria-hidden="true" />}
              title="No payment requests found"
              description={
                isConnected
                  ? "Create a payment link above to request QMS and share it with anyone."
                  : "Connect your wallet to view your payment links, or open a shared payment request URL."
              }
            />
          ) : (
            <div className="space-y-3">
              {combinedItems.map((req) => {
                const target = BigInt(req.amount_wei);
                const received = BigInt(req.received_wei);
                const remaining = target > received ? target - received : 0n;

                return (
                  <div
                    key={req.id}
                    className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-background/60 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {req.description || "Payment Request"}
                        </span>
                        <Badge
                          variant={
                            req.status === "paid"
                              ? "success"
                              : req.status === "partial"
                                ? "warning"
                                : "cyan"
                          }
                        >
                          {req.status.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="font-mono text-xs text-muted-foreground">
                        To {truncateHex(req.recipient_address)} · Requested{" "}
                        <span className="text-foreground">
                          {formatQms(req.amount_wei, 4)} QMS
                        </span>{" "}
                        · Received{" "}
                        <span className="text-accent">
                          {formatQms(req.received_wei, 4)} QMS
                        </span>{" "}
                        · Created {formatRelativeTime(req.created_at)}
                      </p>
                      {req.tx_hash ? (
                        <a
                          href={getExplorerTxUrl(req.tx_hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-accent hover:underline"
                        >
                          <span>Verified Tx {truncateHex(req.tx_hash, 8, 6)}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void copyLink(req.id)}
                      >
                        {copiedId === req.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>Copy Link</span>
                      </Button>

                      {req.status !== "paid" && remaining > 0n ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={settlingId === req.id || !isConnected}
                          onClick={() => void handlePayRequest(req)}
                        >
                          {settlingId === req.id ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Settling…</span>
                            </>
                          ) : (
                            <>
                              <Send className="h-3.5 w-3.5" />
                              <span>Pay {formatQms(remaining, 4)} QMS</span>
                            </>
                          )}
                        </Button>
                      ) : (
                        <Badge variant="success" className="gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Settled</span>
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
