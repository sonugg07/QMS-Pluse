"use client";

import { useState } from "react";
import { Check, Copy, Droplets, ExternalLink, Wallet } from "lucide-react";
import { useAccount, useBalance } from "wagmi";
import { getExplorerAddressUrl, QMS_TESTNET } from "@/config/network";
import { formatQms } from "@/lib/format";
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
  const { address, chainId, isConnected } = useAccount();
  const { data: balance } = useBalance({
    address,
    chainId: QMS_TESTNET.chainId,
    query: { enabled: Boolean(address && chainId === QMS_TESTNET.chainId) },
  });
  const { pushToast } = useToast();
  const [copied, setCopied] = useState(false);

  async function handleCopyAddress() {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    pushToast({
      title: "Address copied",
      description: "Your QMS Testnet wallet address is in the clipboard.",
      variant: "info",
    });
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Receive QMS</CardTitle>
            <CardDescription>
              Use your connected {QMS_TESTNET.name} wallet address to receive
              native {QMS_TESTNET.nativeCurrency.symbol}.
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
            icon={<Wallet className="h-5 w-5" aria-hidden="true" />}
            title="Connect your wallet to receive QMS"
            description="Connect MetaMask or Rabby from the top bar to view your QMS Testnet receiving address, live balance, and explorer link."
          />
        ) : (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#F1F5FC]">
                Your Receiving Wallet Address
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  readOnly
                  value={address}
                  className="flex-1 font-mono text-xs"
                  aria-label="Connected wallet address"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopyAddress()}
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>{copied ? "Copied" : "Copy Address"}</span>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-[#090E1B]/70 p-4">
                <p className="text-xs text-[#94A3B8]">Current Wallet Balance</p>
                <p className="mt-1 font-mono text-lg font-semibold text-[#F1F5FC]">
                  {chainId === QMS_TESTNET.chainId
                    ? balance
                      ? `${formatQms(balance.value, 4)} QMS`
                      : "Loading…"
                    : `Switch to Chain ${QMS_TESTNET.chainId}`}
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#090E1B]/70 p-4">
                <p className="text-xs text-[#94A3B8]">Network &amp; Faucet</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={getExplorerAddressUrl(address)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>QMS Scan</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                  <Button asChild variant="secondary" size="sm">
                    <a
                      href={QMS_TESTNET.faucetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Droplets className="h-3.5 w-3.5 text-[#36C5D9]" />
                      <span>Testnet Faucet</span>
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
