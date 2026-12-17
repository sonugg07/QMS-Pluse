"use client";

import { useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, QrCode, Share2 } from "lucide-react";
import { useAccount } from "wagmi";
import { QMS_TESTNET } from "@/config/network";
import { parseQmsAmountWei } from "@/lib/validation";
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
import { EmptyState } from "@/components/dashboard/empty-state";
import { useToast } from "@/components/ui/toast";

export function ReceiveQmsTab() {
  const { address, isConnected } = useAccount();
  const { pushToast } = useToast();
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [copiedMode, setCopiedMode] = useState<"address" | "link" | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const amountError = useMemo(() => {
    if (!amount.trim()) return null;
    try {
      parseQmsAmountWei(amount);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "Invalid amount.";
    }
  }, [amount]);

  const paymentUrl = useMemo(() => {
    if (!address) return "";
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://qmspulse.app";
    const url = new URL("/pay", origin);
    url.searchParams.set("tab", "send");
    url.searchParams.set("to", address);
    if (amount.trim() && !amountError) {
      url.searchParams.set("amount", amount.trim());
    }
    if (description.trim()) {
      url.searchParams.set("note", description.trim());
    }
    return url.toString();
  }, [address, amount, amountError, description]);

  async function copyText(text: string, mode: "address" | "link") {
    await navigator.clipboard.writeText(text);
    setCopiedMode(mode);
    pushToast({
      title: mode === "address" ? "Address copied" : "Payment link copied",
      variant: "info",
    });
    setTimeout(() => setCopiedMode(null), 1800);
  }

  async function handleShare() {
    if (!paymentUrl) return;
    setShareFeedback(null);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `QMS Payment Request${amount ? ` (${amount} QMS)` : ""}`,
          text: description || "Send QMS on QMS Testnet",
          url: paymentUrl,
        });
        return;
      } catch {
        // Fall through to clipboard copy if user dismissed native share
      }
    }
    await copyText(paymentUrl, "link");
    setShareFeedback("Payment link copied to clipboard.");
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Receive QMS</CardTitle>
            <CardDescription>
              Share your {QMS_TESTNET.name} wallet QR code or pre-filled payment
              request link.
            </CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-[11px]">
            Chain {QMS_TESTNET.chainId}
          </Badge>
        </div>
      </CardHeader>

      <CardContent>
        {!isConnected || !address ? (
          <EmptyState
            icon={<QrCode className="h-5 w-5" aria-hidden="true" />}
            title="Connect your wallet to receive QMS"
            description="Connect MetaMask or Rabby from the top bar to display your QMS Testnet QR code and generate shareable payment links."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr]">
            <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-white p-4">
              <QRCodeSVG
                value={paymentUrl || address}
                size={196}
                bgColor="#FFFFFF"
                fgColor="#101729"
                level="M"
              />
              <span className="mt-2 font-mono text-[10px] font-medium text-[#101729]">
                QMS Testnet ({QMS_TESTNET.chainId})
              </span>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-foreground">
                  Your Wallet Address
                </span>
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={address}
                    className="font-mono text-xs"
                    aria-label="Connected wallet address"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void copyText(address, "address")}
                  >
                    {copiedMode === "address" ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span>Copy</span>
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="receive-amount"
                    className="text-xs font-medium text-foreground"
                  >
                    Optional Amount (QMS)
                  </label>
                  <Input
                    id="receive-amount"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 5.0"
                    className="font-mono text-xs"
                  />
                  {amountError ? (
                    <p className="text-xs text-red-300">{amountError}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="receive-note"
                    className="text-xs font-medium text-foreground"
                  >
                    Payment Description (optional)
                  </label>
                  <Input
                    id="receive-note"
                    maxLength={140}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Coffee or invoice #12"
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-foreground">
                  Shareable Payment Link
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    readOnly
                    value={paymentUrl}
                    className="flex-1 font-mono text-xs"
                    aria-label="Shareable payment link"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void copyText(paymentUrl, "link")}
                  >
                    {copiedMode === "link" ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span>Copy Link</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleShare()}
                  >
                    <Share2 className="h-4 w-4" />
                    <span>Share</span>
                  </Button>
                </div>
                {shareFeedback ? (
                  <p className="text-xs text-emerald-300">{shareFeedback}</p>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
