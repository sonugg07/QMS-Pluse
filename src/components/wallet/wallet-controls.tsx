"use client";

import { useState } from "react";
import Image from "next/image";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Layers,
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
  type Connector,
} from "wagmi";
import { resolveWalletBrand, SUPPORTED_WALLETS } from "@/config/logos";
import { getExplorerAddressUrl, QMS_TESTNET } from "@/config/network";
import { formatQms } from "@/lib/format";
import { truncateHex } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { QmsTokenLogo } from "@/components/ui/qms-logo";
import { useToast } from "@/components/ui/toast";

interface WalletControlsProps {
  tone?: "default" | "on-blue";
}

export function WalletControls({ tone = "default" }: WalletControlsProps) {
  const { address, chainId, isConnected, connector } = useAccount();
  const {
    connectors,
    connectAsync,
    isPending: isConnecting,
    error: connectError,
  } = useConnect();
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

  const [connectOpen, setConnectOpen] = useState(false);
  const [showWalletList, setShowWalletList] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  const isWrongNetwork = isConnected && chainId !== QMS_TESTNET.chainId;
  const isSessionVerified =
    Boolean(address && authenticatedAddress) &&
    address!.toLowerCase() === authenticatedAddress!.toLowerCase();

  const hasInjectedProvider =
    typeof window !== "undefined" &&
    Boolean((window as unknown as { ethereum?: unknown }).ethereum);

  // Prefer specific EIP-6963 discovered wallets when available; keep generic injected fallback if needed
  const specificConnectors = connectors.filter(
    (c) => c.id !== "injected" && c.name.toLowerCase() !== "injected"
  );
  const displayConnectors =
    specificConnectors.length > 0 ? specificConnectors : connectors;
  const injectedAvailable =
    hasInjectedProvider || specificConnectors.length > 0;
  const primaryConnector =
    connectors.find((c) => c.id === "injected") ?? displayConnectors[0];

  async function handleConnectWith(selectedConnector: Connector) {
    setWalletNotice(null);
    if (!hasInjectedProvider && selectedConnector.id === "injected") {
      const msg =
        "No browser EVM wallet detected. Install MetaMask, Rabby, or another EIP-1193 wallet.";
      setWalletNotice(msg);
      pushToast({ title: "Wallet not detected", description: msg, variant: "error" });
      return;
    }

    try {
      await connectAsync({ connector: selectedConnector });
      setConnectOpen(false);
      pushToast({
        title: "Wallet connected",
        description: `Connected via ${selectedConnector.name}`,
        variant: "success",
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Wallet connection rejected.";
      setWalletNotice(msg);
      pushToast({ title: "Connection failed", description: msg, variant: "error" });
    }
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
      <Dialog.Root
        open={connectOpen}
        onOpenChange={(open) => {
          setConnectOpen(open);
          if (open) {
            setWalletNotice(null);
            setShowWalletList(false);
          }
        }}
      >
        <Dialog.Trigger asChild>
          <Button
            type="button"
            size="sm"
            disabled={isConnecting}
            className={
              tone === "on-blue"
                ? "shrink-0 whitespace-nowrap rounded-full border border-white/90 bg-white bg-none px-4 font-semibold text-[#0D58F2] shadow-sm hover:bg-[#EEF4FF]"
                : "shrink-0 whitespace-nowrap rounded-full bg-gradient-to-r from-[#0D58F2] to-[#6D5DF6] px-4 text-[#F1F5FC] shadow-sm hover:opacity-95"
            }
          >
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isConnecting ? "Connecting…" : "Connect Wallet"}</span>
          </Button>
        </Dialog.Trigger>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm" />
          <Dialog.Content className="qms-adaptive-surface fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-[390px] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-slate-200 bg-white p-5 text-[#0F172A] shadow-2xl focus:outline-none dark:border-[#283963] dark:bg-[#131C33] dark:text-[#F1F5FC]">
            <div className="flex items-start justify-between gap-3">
              <Dialog.Title className="text-lg font-bold tracking-tight text-[#0F172A]">
                Connect to QMS Pulse
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-[#0F172A]"
                  aria-label="Close connect wallet modal"
                >
                  <X className="h-4 w-4" />
                </Button>
              </Dialog.Close>
            </div>

            <Dialog.Description className="mt-2 text-xs leading-relaxed text-slate-600">
              Pick how you want to connect. You&apos;ll approve it in your
              wallet. Active network:{" "}
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <QmsTokenLogo className="h-4 w-4 rounded" />
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span>{QMS_TESTNET.name} ({QMS_TESTNET.chainId})</span>
              </span>
              .
            </Dialog.Description>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                disabled={isConnecting}
                onClick={() => {
                  if (primaryConnector) {
                    void handleConnectWith(primaryConnector);
                  } else {
                    setWalletNotice(
                      "No browser EVM wallet detected. Install MetaMask or Rabby below."
                    );
                  }
                }}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFF] p-3.5 text-left shadow-xs transition-colors hover:border-[#0D58F2]/40 hover:bg-blue-50/40 disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#6D5DF6] shadow-xs">
                    <Wallet className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#0F172A]">
                        Browser wallet
                      </span>
                      {injectedAvailable ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                          Detected
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs leading-snug text-slate-500">
                      Use the wallet installed in this browser
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
              </button>

              {specificConnectors.length > 1 ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFF] shadow-xs">
                  <button
                    type="button"
                    onClick={() => setShowWalletList((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition-colors hover:bg-slate-100/70"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0D58F2] to-[#6D5DF6] text-white shadow-xs">
                        <Layers className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#0F172A]">
                            Choose extension
                          </span>
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0D58F2]">
                            {specificConnectors.length} found
                          </span>
                        </div>
                        <p className="text-xs leading-snug text-slate-500">
                          Pick MetaMask, Rabby, Coinbase, or another wallet
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        showWalletList ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {showWalletList ? (
                    <div className="grid max-h-[148px] grid-cols-2 gap-1.5 overflow-y-auto border-t border-slate-200 bg-white p-2.5">
                      {specificConnectors.map((conn) => {
                        const brand = resolveWalletBrand(conn.name, conn.id);
                        const logoSrc = conn.icon || brand.logo;
                        return (
                          <button
                            key={conn.uid}
                            type="button"
                            disabled={isConnecting}
                            onClick={() => void handleConnectWith(conn)}
                            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFF] px-2.5 py-1.5 text-left transition-colors hover:border-[#0D58F2]/40 hover:bg-blue-50/40 disabled:opacity-50"
                          >
                            <Image
                              src={logoSrc}
                              alt={conn.name}
                              width={20}
                              height={20}
                              unoptimized
                              className="h-5 w-5 shrink-0 rounded object-cover"
                            />
                            <span className="truncate text-[11px] font-medium text-[#0F172A]">
                              {conn.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : (
                <a
                  href="https://metamask.io/download/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFF] p-3.5 text-left transition-colors hover:border-[#0D58F2]/40 hover:bg-blue-50/40"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <Image
                        src="/logos/wallets/metamask.jpg"
                        alt="MetaMask"
                        width={32}
                        height={32}
                        className="h-8 w-8 rounded-lg object-cover"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <span className="block text-sm font-semibold text-[#0F172A]">
                        Install MetaMask or Rabby
                      </span>
                      <p className="text-xs leading-snug text-slate-500">
                        Recommended EVM browser extensions for QMS Testnet
                      </p>
                    </div>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                </a>
              )}
            </div>

            {walletNotice || connectError ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700"
              >
                {walletNotice ?? connectError?.message}
              </p>
            ) : null}

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200 pt-3.5">
              <span className="shrink-0 text-[11px] font-medium text-slate-500">
                Works With EVM Wallets
              </span>
              <div className="flex items-center gap-1.5">
                {SUPPORTED_WALLETS.slice(0, 6).map((wallet) => (
                  <a
                    key={wallet.id}
                    href={wallet.installUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={wallet.name}
                    className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white transition-transform hover:scale-110"
                  >
                    <Image
                      src={wallet.logo}
                      alt={wallet.name}
                      width={24}
                      height={24}
                      className="h-full w-full object-cover"
                    />
                  </a>
                ))}
              </div>
            </div>

            <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-500">
              New to wallets? Install MetaMask or Rabby, then pick Browser
              wallet.
            </p>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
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
            className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 shadow-xl"
          >
            {walletNotice}
          </div>
        ) : null}
      </div>
    );
  }

  const activeBrand = resolveWalletBrand(connector?.name, connector?.id);

  return (
    <Dialog.Root open={accountOpen} onOpenChange={setAccountOpen}>
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="shrink-0 gap-2 whitespace-nowrap rounded-full border border-slate-200 bg-white text-[#0F172A] shadow-xs hover:border-[#0D58F2]/40 hover:bg-slate-50 dark:border-[#2B3D6B] dark:bg-[#16213E] dark:text-[#F1F5FC] dark:hover:bg-[#1C2A4D]"
        >
          <Image
            src={connector?.icon || activeBrand.logo}
            alt={connector?.name ?? activeBrand.name}
            width={16}
            height={16}
            unoptimized
            className="h-4 w-4 rounded-sm object-cover"
          />
          <span className="hidden font-mono text-xs font-semibold text-[#0D58F2] sm:inline">
            {balance ? `${formatQms(balance.value, 3)} QMS` : "— QMS"}
          </span>
          <span className="font-mono text-xs text-[#0F172A]">
            {truncateHex(address)}
          </span>
          {isSessionVerified ? (
            <ShieldCheck
              className="h-3.5 w-3.5 text-emerald-600"
              aria-label="Verified wallet session"
            />
          ) : null}
        </Button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm" />
        <Dialog.Content className="qms-glass qms-adaptive-surface fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 p-5 text-[#0F172A] shadow-2xl focus:outline-none dark:border-[#283963] dark:text-[#F1F5FC]">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Image
                src={connector?.icon || activeBrand.logo}
                alt={connector?.name ?? activeBrand.name}
                width={32}
                height={32}
                unoptimized
                className="h-8 w-8 rounded-lg border border-slate-200 object-cover"
              />
              <div>
                <Dialog.Title className="text-base font-semibold text-[#0F172A]">
                  Connected Wallet
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs text-slate-500">
                  {connector?.name ?? activeBrand.name} · {QMS_TESTNET.name}
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close wallet dialog">
                <X className="h-4 w-4" />
              </Button>
            </Dialog.Close>
          </div>

          <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-500">
                Address
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="truncate font-mono text-xs text-[#0F172A]">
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
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-2.5">
              <span className="text-xs text-slate-500">Testnet Balance</span>
              <span className="font-mono text-sm font-semibold text-[#0F172A]">
                {balance ? `${formatQms(balance.value, 6)} QMS` : "Loading…"}
              </span>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-2.5">
              <span className="text-xs text-slate-500">Persistence Auth</span>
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
            <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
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
