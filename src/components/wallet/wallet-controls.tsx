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
import { QmsLogoMark } from "@/components/ui/qms-logo";
import { useToast } from "@/components/ui/toast";

export function WalletControls() {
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
            className="bg-gradient-to-r from-[#8665F7] to-[#6E4EE8] text-[#F1F5FC] shadow-sm hover:from-[#9274FA] hover:to-[#795AEF]"
          >
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isConnecting ? "Connecting…" : "Connect Wallet"}</span>
          </Button>
        </Dialog.Trigger>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
          <Dialog.Content className="qms-glass fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-[390px] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/12 p-5 shadow-2xl focus:outline-none">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <QmsLogoMark className="h-8 w-8 shrink-0 shadow-[0_0_16px_-4px_rgba(134,101,247,0.65)]" />
                <Dialog.Title className="text-base font-bold text-[#F1F5FC]">
                  Connect to QMS Pulse
                </Dialog.Title>
              </div>
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-full"
                  aria-label="Close connect wallet modal"
                >
                  <X className="h-4 w-4" />
                </Button>
              </Dialog.Close>
            </div>

            <Dialog.Description className="mt-2.5 text-xs leading-relaxed text-[#94A3B8]">
              Pick how you want to connect. You&apos;ll approve it in your
              wallet. Active network:{" "}
              <span className="inline-flex items-center gap-1 font-medium text-[#E7ECF5]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {QMS_TESTNET.name} ({QMS_TESTNET.chainId})
              </span>
              .
            </Dialog.Description>

            <div className="mt-4 space-y-2.5">
              {/* Option 1: Clean single Browser Wallet card (matches compact reference UX) */}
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
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.1] bg-[#0D1426]/95 p-3.5 text-left transition-colors hover:border-[#8665F7]/50 hover:bg-[#151F35] disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#090E1B]">
                    <Image
                      src="/logos/wallets/browser-wallet.png"
                      alt="Browser wallet"
                      width={32}
                      height={32}
                      className="h-7 w-7 rounded-md object-cover"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#F1F5FC]">
                        Browser wallet
                      </span>
                      {injectedAvailable ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                          Detected
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs leading-snug text-[#94A3B8]">
                      Use the wallet installed in this browser
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[#94A3B8]"
                  aria-hidden="true"
                />
              </button>

              {/* Option 2: Collapsed specific extension picker OR MetaMask install link */}
              {specificConnectors.length > 1 ? (
                <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#0D1426]/95">
                  <button
                    type="button"
                    onClick={() => setShowWalletList((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition-colors hover:bg-[#151F35]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#15213D]">
                        <Wallet
                          className="h-5 w-5 text-[#36C5D9]"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#F1F5FC]">
                            Choose extension
                          </span>
                          <span className="rounded-full bg-[#36C5D9]/15 px-2 py-0.5 font-mono text-[10px] font-medium text-[#36C5D9]">
                            {specificConnectors.length} found
                          </span>
                        </div>
                        <p className="text-xs leading-snug text-[#94A3B8]">
                          Pick MetaMask, Rabby, Coinbase, or another wallet
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#94A3B8] transition-transform ${
                        showWalletList ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {showWalletList ? (
                    <div className="grid max-h-[148px] grid-cols-2 gap-1.5 overflow-y-auto border-t border-white/[0.08] p-2.5">
                      {specificConnectors.map((conn) => {
                        const brand = resolveWalletBrand(conn.name, conn.id);
                        const logoSrc = conn.icon || brand.logo;
                        return (
                          <button
                            key={conn.uid}
                            type="button"
                            disabled={isConnecting}
                            onClick={() => void handleConnectWith(conn)}
                            className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#090E1B]/90 px-2.5 py-1.5 text-left transition-colors hover:border-[#8665F7]/50 hover:bg-[#151F35] disabled:opacity-50"
                          >
                            <Image
                              src={logoSrc}
                              alt={conn.name}
                              width={20}
                              height={20}
                              unoptimized
                              className="h-5 w-5 shrink-0 rounded object-cover"
                            />
                            <span className="truncate text-[11px] font-medium text-[#F1F5FC]">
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
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.1] bg-[#0D1426]/95 p-3.5 text-left transition-colors hover:border-[#36C5D9]/45 hover:bg-[#151F35]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#090E1B]">
                      <Image
                        src="/logos/wallets/metamask.jpg"
                        alt="MetaMask"
                        width={32}
                        height={32}
                        className="h-8 w-8 rounded-lg object-cover"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <span className="block text-sm font-semibold text-[#F1F5FC]">
                        Install MetaMask or Rabby
                      </span>
                      <p className="text-xs leading-snug text-[#94A3B8]">
                        Recommended EVM browser extensions for QMS Testnet
                      </p>
                    </div>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-[#94A3B8]"
                    aria-hidden="true"
                  />
                </a>
              )}
            </div>

            {walletNotice || connectError ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11px] text-red-300"
              >
                {walletNotice ?? connectError?.message}
              </p>
            ) : null}

            {/* Single-line Works With strip (compact circular icons matching example) */}
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3.5">
              <span className="shrink-0 text-[11px] font-medium text-[#94A3B8]">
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
                    className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#090E1B] transition-transform hover:scale-110"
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

            <p className="mt-3 text-center text-[11px] leading-relaxed text-[#64748B]">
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
            className="absolute right-0 top-11 z-50 w-72 rounded-lg border border-destructive/40 bg-[#151F35] p-3 text-xs text-red-300 shadow-xl"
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
          className="gap-2 border border-white/10 bg-[#151F35]/90 hover:border-[#8665F7]/40 hover:bg-[#1A2742]"
        >
          <Image
            src={connector?.icon || activeBrand.logo}
            alt={connector?.name ?? activeBrand.name}
            width={16}
            height={16}
            unoptimized
            className="h-4 w-4 rounded-sm object-cover"
          />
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
            <div className="flex items-center gap-2.5">
              <Image
                src={connector?.icon || activeBrand.logo}
                alt={connector?.name ?? activeBrand.name}
                width={32}
                height={32}
                unoptimized
                className="h-8 w-8 rounded-lg border border-white/10 object-cover"
              />
              <div>
                <Dialog.Title className="text-base font-semibold text-[#F1F5FC]">
                  Connected Wallet
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs text-[#94A3B8]">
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
