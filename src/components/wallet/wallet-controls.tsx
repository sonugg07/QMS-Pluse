"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  LogOut,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  useAccount,
  useBalance,
  useConnect,
  useDisconnect,
  useSwitchChain,
} from "wagmi";
import { getExplorerAddressUrl, QMS_TESTNET } from "@/config/network";
import { formatQms } from "@/lib/format";
import { truncateHex } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function WalletControls() {
  const { address, chainId, isConnected, connector } = useAccount();
  const { connectors, connect, isPending: isConnecting, error: connectError } =
    useConnect();
  const { disconnect } = useDisconnect();
  const { switchChainAsync, isPending: isSwitching } = useSwitchChain();
  const { data: balance } = useBalance({
    address,
    chainId: QMS_TESTNET.chainId,
    query: {
      enabled: Boolean(address && chainId === QMS_TESTNET.chainId),
      refetchInterval: 15_000,
    },
  });

  const {
    authenticatedAddress,
    isAuthenticating,
    authError,
    signInWithWallet,
    signOutWallet,
  } = useQmsPulse();
  const { pushToast } = useToast();

  const [accountOpen, setAccountOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  const isWrongNetwork = isConnected && chainId !== QMS_TESTNET.chainId;
  const isSessionVerified =
    Boolean(address && authenticatedAddress) &&
    address!.toLowerCase() === authenticatedAddress!.toLowerCase();

  async function handleConnect() {
    setWalletNotice(null);
    const hasInjected =
      typeof window !== "undefined" &&
      Boolean((window as unknown as { ethereum?: unknown }).ethereum);
    if (!hasInjected) {
      const msg =
        "No injected EVM wallet found. Install MetaMask or Rabby to connect.";
      setWalletNotice(msg);
      pushToast({ title: "Wallet not found", description: msg, variant: "error" });
      return;
    }

    const injectedConnector = connectors[0];
    if (!injectedConnector) {
      setWalletNotice("Wallet connector unavailable.");
      return;
    }

    connect({ connector: injectedConnector });
  }

  async function handleSwitchNetwork() {
    setWalletNotice(null);
    try {
      await switchChainAsync({ chainId: QMS_TESTNET.chainId });
      pushToast({
        title: "Switched to QMS Testnet",
        description: `Chain ID ${QMS_TESTNET.chainId} active.`,
        variant: "success",
      });
    } catch (err) {
      try {
        const provider = (await connector?.getProvider()) as
          | {
              request?: (args: {
                method: string;
                params?: unknown[];
              }) => Promise<unknown>;
            }
          | undefined;

        if (!provider?.request) {
          throw err;
        }

        await provider.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: `0x${QMS_TESTNET.chainId.toString(16)}`,
              chainName: QMS_TESTNET.name,
              nativeCurrency: QMS_TESTNET.nativeCurrency,
              rpcUrls: [QMS_TESTNET.rpcUrl],
              blockExplorerUrls: [QMS_TESTNET.explorerUrl],
            },
          ],
        });
        pushToast({
          title: "QMS Testnet added",
          description: `Connected to Chain ID ${QMS_TESTNET.chainId}.`,
          variant: "success",
        });
      } catch (addErr) {
        const msg =
          addErr instanceof Error
            ? addErr.message
            : "Could not switch to QMS Testnet (19480).";
        setWalletNotice(msg);
        pushToast({
          title: "Network switch failed",
          description: msg,
          variant: "error",
        });
      }
    }
  }

  async function handleCopy() {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    pushToast({
      title: "Address copied",
      description: truncateHex(address),
      variant: "info",
    });
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleVerifySession() {
    const ok = await signInWithWallet();
    if (ok) {
      pushToast({
        title: "Wallet signature verified",
        description: "Persistent profile session active.",
        variant: "success",
      });
    }
  }

  if (!isConnected || !address) {
    return (
      <div className="relative flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={handleConnect}
          disabled={isConnecting}
          className="bg-gradient-to-r from-[#8665F7] to-[#6E4EE8] text-[#F1F5FC] shadow-sm hover:from-[#9274FA] hover:to-[#795AEF]"
        >
          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isConnecting ? "Connecting…" : "Connect Wallet"}</span>
        </Button>

        {walletNotice || connectError ? (
          <div
            role="alert"
            className="absolute right-0 top-11 z-50 w-72 rounded-lg border border-destructive/40 bg-[#151F35] p-3 text-xs text-red-300 shadow-xl"
          >
            {walletNotice ?? connectError?.message}
          </div>
        ) : null}
      </div>
    );
  }

  if (isWrongNetwork) {
    return (
      <div className="relative flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="destructive"
          onClick={handleSwitchNetwork}
          disabled={isSwitching}
        >
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {isSwitching ? "Switching…" : `Switch to ${QMS_TESTNET.name}`}
          </span>
        </Button>
        {walletNotice ? (
          <div
            role="alert"
            className="absolute right-0 top-11 z-50 w-72 rounded-lg border border-destructive/40 bg-[#151F35] p-3 text-xs text-red-300 shadow-xl"
          >
            {walletNotice}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <Dialog.Root open={accountOpen} onOpenChange={setAccountOpen}>
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="gap-2 border border-white/10 bg-[#151F35]/90 hover:border-[#8665F7]/40 hover:bg-[#1A2742]"
        >
          <span className="hidden font-mono text-xs text-[#36C5D9] sm:inline">
            {balance ? `${formatQms(balance.value, 3)} QMS` : "— QMS"}
          </span>
          <span className="font-mono text-xs text-[#F1F5FC]">
            {truncateHex(address)}
          </span>
          {isSessionVerified ? (
            <ShieldCheck
              className="h-3.5 w-3.5 text-emerald-400"
              aria-label="Verified wallet session"
            />
          ) : null}
        </Button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
        <Dialog.Content className="qms-glass fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-white/10 p-5 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Dialog.Title className="text-base font-semibold text-[#F1F5FC]">
                Connected Wallet
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-[#94A3B8]">
                {connector?.name ?? "Injected Wallet"} · {QMS_TESTNET.name}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close wallet dialog">
                <X className="h-4 w-4" />
              </Button>
            </Dialog.Close>
          </div>

          <div className="mt-4 space-y-3 rounded-lg border border-white/[0.08] bg-[#090E1B]/70 p-3.5">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                Address
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="truncate font-mono text-xs text-[#F1F5FC]">
                  {address}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleCopy}
                  aria-label="Copy wallet address"
                  className="h-7 w-7 shrink-0"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.08] pt-2.5">
              <span className="text-xs text-[#94A3B8]">Testnet Balance</span>
              <span className="font-mono text-sm font-semibold text-[#F1F5FC]">
                {balance ? `${formatQms(balance.value, 6)} QMS` : "Loading…"}
              </span>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.08] pt-2.5">
              <span className="text-xs text-[#94A3B8]">Persistence Auth</span>
              {isSessionVerified ? (
                <Badge variant="success">Verified</Badge>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleVerifySession()}
                  disabled={isAuthenticating}
                >
                  {isAuthenticating ? "Signing…" : "Sign to Verify"}
                </Button>
              )}
            </div>
          </div>

          {authError ? (
            <p className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-red-300">
              {authError}
            </p>
          ) : null}

          <div className="mt-4 flex items-center justify-between gap-2">
            <Button asChild variant="outline" size="sm">
              <a
                href={getExplorerAddressUrl(address)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>View on QMS Scan</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                void signOutWallet();
                disconnect();
                setAccountOpen(false);
                pushToast({
                  title: "Wallet disconnected",
                  variant: "info",
                });
              }}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Disconnect</span>
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
