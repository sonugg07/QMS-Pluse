"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Check,
  Copy,
  ExternalLink,
  HelpCircle,
  Layers,
  Loader2,
  Network,
  Radio,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { isAddress } from "viem";
import { useAccount, useSwitchChain } from "wagmi";
import {
  getExplorerAddressUrl,
  isValidRpcUrl,
  QMS_TESTNET,
} from "@/config/network";
import {
  GOVERNANCE_CONTRACT_STORAGE_KEY,
  QMS_GOVERNANCE_CONTRACT_ADDRESS,
} from "@/contracts/qmsGovernanceRewards";
import {
  MEMO_ESCROW_CONTRACT_STORAGE_KEY,
  QMS_MEMO_ESCROW_CONTRACT_ADDRESS,
} from "@/contracts/qmsMemoEscrow";
import {
  QMS_STRATEGY_CONTRACT_ADDRESS,
  STRATEGY_CONTRACT_STORAGE_KEY,
} from "@/contracts/qmsStrategyVault";
import { truncateHex } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { SidebarResourcesList } from "@/components/layout/resource-links";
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
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { WalletControls } from "@/components/wallet/wallet-controls";
import { useToast } from "@/components/ui/toast";

interface LinkedContractInfo {
  id: string;
  name: string;
  purpose: string;
  address: string | null;
  source: "env" | "local" | "none";
  appHref: string;
  appLabel: string;
}

export default function SettingsPage() {
  const { address, chainId, isConnected } = useAccount();
  const { switchChainAsync, isPending: switchingNetwork } = useSwitchChain();
  const {
    authenticatedAddress,
    isAuthenticating,
    signInWithWallet,
    signOutWallet,
    backupRpcUrl,
    setBackupRpcUrl,
    rpcStatus,
    transportMode,
    head,
    refreshHead,
  } = useQmsPulse();
  const { pushToast } = useToast();

  const [displayName, setDisplayName] = useState("");
  const [backupInput, setBackupInput] = useState(backupRpcUrl ?? "");
  const [compactAddresses, setCompactAddresses] = useState(true);
  const [strategyAlerts, setStrategyAlerts] = useState(true);
  const [saving, setSaving] = useState(false);

  const [testingRpc, setTestingRpc] = useState(false);
  const [rpcTestResult, setRpcTestResult] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [addingNetwork, setAddingNetwork] = useState(false);

  const [localContracts, setLocalContracts] = useState<{
    memo: string | null;
    strategy: string | null;
    governance: string | null;
  }>({ memo: null, strategy: null, governance: null });

  const isSessionVerified =
    Boolean(address && authenticatedAddress) &&
    address!.toLowerCase() === authenticatedAddress!.toLowerCase();

  useEffect(() => {
    setBackupInput(backupRpcUrl ?? "");
  }, [backupRpcUrl]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setLocalContracts({
      memo: window.localStorage.getItem(MEMO_ESCROW_CONTRACT_STORAGE_KEY),
      strategy: window.localStorage.getItem(STRATEGY_CONTRACT_STORAGE_KEY),
      governance: window.localStorage.getItem(GOVERNANCE_CONTRACT_STORAGE_KEY),
    });
  }, []);

  useEffect(() => {
    if (!address) return;
    let active = true;
    async function loadPrefs() {
      try {
        const res = await fetch(
          `/api/settings?address=${encodeURIComponent(address!)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          preferences?: {
            display_name: string | null;
            backup_rpc_url: string | null;
            compact_addresses: boolean;
            strategy_alerts: boolean;
          } | null;
        };
        if (active && json.preferences) {
          setDisplayName(json.preferences.display_name ?? "");
          if (json.preferences.backup_rpc_url) {
            setBackupInput(json.preferences.backup_rpc_url);
          }
          setCompactAddresses(json.preferences.compact_addresses);
          setStrategyAlerts(json.preferences.strategy_alerts);
        }
      } catch {
        // Non-blocking
      }
    }
    void loadPrefs();
    return () => {
      active = false;
    };
  }, [address]);

  async function copyValue(id: string, value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
      pushToast({
        title: `${label} copied`,
        description: truncateHex(value, 10, 6),
        variant: "success",
      });
    } catch {
      pushToast({
        title: "Copy failed",
        description: "Clipboard permission unavailable in this browser.",
        variant: "error",
      });
    }
  }

  async function handleAddOrSwitchQmsNetwork() {
    setAddingNetwork(true);
    try {
      if (isConnected) {
        await switchChainAsync({ chainId: QMS_TESTNET.chainId });
        pushToast({
          title: "Network ready",
          description: `Wallet switched to ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}).`,
          variant: "success",
        });
        return;
      }

      const eth =
        typeof window !== "undefined"
          ? (window as unknown as {
              ethereum?: {
                request: (args: {
                  method: string;
                  params?: unknown[];
                }) => Promise<unknown>;
              };
            }).ethereum
          : undefined;

      if (!eth) {
        throw new Error("No EVM browser wallet detected.");
      }

      await eth.request({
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
        description: `Chain ${QMS_TESTNET.chainId} added to your browser wallet.`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Network setup failed",
        description:
          err instanceof Error
            ? err.message
            : "Could not add or switch to QMS Testnet.",
        variant: "error",
      });
    } finally {
      setAddingNetwork(false);
    }
  }

  async function handleTestRpcEndpoint() {
    const targetUrl = backupInput.trim() || QMS_TESTNET.rpcUrl;
    if (!isValidRpcUrl(targetUrl)) {
      setRpcTestResult("Enter a valid https:// RPC URL first.");
      return;
    }

    setTestingRpc(true);
    setRpcTestResult(null);
    const started = performance.now();
    try {
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_blockNumber",
          params: [],
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        result?: string;
        error?: { message?: string };
      };
      if (json.error || !json.result) {
        throw new Error(json.error?.message || "Invalid JSON-RPC response.");
      }
      const blockNum = parseInt(json.result, 16);
      const ms = Math.round(performance.now() - started);
      setRpcTestResult(
        `Healthy · Block #${blockNum.toLocaleString()} · ${ms} ms`
      );
      void refreshHead();
    } catch (err) {
      setRpcTestResult(
        `Unreachable: ${err instanceof Error ? err.message : "RPC failed"}`
      );
    } finally {
      setTestingRpc(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const trimmedBackup = backupInput.trim();
    if (trimmedBackup && !isValidRpcUrl(trimmedBackup)) {
      pushToast({
        title: "Invalid RPC URL",
        description: "Enter a valid https:// backup RPC endpoint.",
        variant: "error",
      });
      return;
    }

    setBackupRpcUrl(trimmedBackup || null);

    if (!isConnected || !address) {
      pushToast({
        title: "Saved locally",
        description: "Backup RPC saved in browser storage.",
        variant: "success",
      });
      return;
    }

    if (!isSessionVerified) {
      pushToast({
        title: "Backup RPC updated locally",
        description:
          "Sign in with your wallet signature to sync profile preferences across devices.",
        variant: "info",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletAddress: address,
          displayName: displayName.trim() || null,
          backupRpcUrl: trimmedBackup || null,
          compactAddresses,
          strategyAlerts,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Could not save preferences.");
      }
      pushToast({
        title: "Preferences synced",
        description: "Wallet profile and RPC preferences saved.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Error saving settings.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleClearLocalContracts() {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(MEMO_ESCROW_CONTRACT_STORAGE_KEY);
    window.localStorage.removeItem(STRATEGY_CONTRACT_STORAGE_KEY);
    window.localStorage.removeItem(GOVERNANCE_CONTRACT_STORAGE_KEY);
    setLocalContracts({ memo: null, strategy: null, governance: null });
    pushToast({
      title: "Browser contract cache cleared",
      description:
        "Cleared locally linked contract addresses. Revisit each module to re-link or redeploy.",
      variant: "info",
    });
  }

  const linkedContracts: LinkedContractInfo[] = [
    {
      id: "memo",
      name: "QmsMemoEscrow",
      purpose: "Encrypted Memos & Multi-Token Escrow",
      address:
        QMS_MEMO_ESCROW_CONTRACT_ADDRESS ??
        (localContracts.memo && isAddress(localContracts.memo)
          ? localContracts.memo
          : null),
      source: QMS_MEMO_ESCROW_CONTRACT_ADDRESS
        ? "env"
        : localContracts.memo
          ? "local"
          : "none",
      appHref: "/pay?tab=memo",
      appLabel: "Open QMS Pay",
    },
    {
      id: "strategy",
      name: "QmsStrategyVault",
      purpose: "Time-Locked QMS Vault Strategies",
      address:
        QMS_STRATEGY_CONTRACT_ADDRESS ??
        (localContracts.strategy && isAddress(localContracts.strategy)
          ? localContracts.strategy
          : null),
      source: QMS_STRATEGY_CONTRACT_ADDRESS
        ? "env"
        : localContracts.strategy
          ? "local"
          : "none",
      appHref: "/strategy",
      appLabel: "Open Strategy Lab",
    },
    {
      id: "governance",
      name: "QmsGovernanceRewards",
      purpose: "Proposals, Voting & Participation Rewards",
      address:
        QMS_GOVERNANCE_CONTRACT_ADDRESS ??
        (localContracts.governance && isAddress(localContracts.governance)
          ? localContracts.governance
          : null),
      source: QMS_GOVERNANCE_CONTRACT_ADDRESS
        ? "env"
        : localContracts.governance
          ? "local"
          : "none",
      appHref: "/governance",
      appLabel: "Open Governance",
    },
  ];

  const hasLocalContractOverrides = Boolean(
    localContracts.memo || localContracts.strategy || localContracts.governance
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5FC]">
            Settings
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Manage wallet authentication, QMS Testnet RPC failover, linked
            contracts, and official ecosystem destinations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-[11px]">
            Chain {QMS_TESTNET.chainId}
          </Badge>
          <Badge
            variant={
              rpcStatus === "connected"
                ? "success"
                : rpcStatus === "degraded"
                  ? "warning"
                  : "secondary"
            }
            className="font-mono text-[11px]"
          >
            <Activity className="h-3 w-3" aria-hidden="true" />
            <span>
              {rpcStatus} ({transportMode})
              {head ? ` · #${head.latestBlockNumber.toLocaleString()}` : ""}
            </span>
          </Badge>
          <Button asChild size="sm" variant="outline">
            <Link href="/help">
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>How It Works</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Top Row: Wallet Auth + Preferences */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Wallet, Network & Session Auth */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet
                className="h-4 w-4 text-[#0D58F2] dark:text-[#67E8F9]"
                aria-hidden="true"
              />
              <span>Wallet &amp; Network Setup</span>
            </CardTitle>
            <CardDescription>
              Wallet signature verification uses single-use nonces with zero
              private key storage.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 dark:border-[#283963] dark:bg-[#10182C]">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-[#0F172A] dark:text-[#F1F5FC]">
                  Connection Status
                </p>
                <p className="mt-0.5 truncate font-mono text-slate-600 dark:text-slate-300">
                  {isConnected && address
                    ? `${address} · Chain ${chainId ?? "—"}`
                    : "Wallet disconnected"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isConnected && address ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void copyValue("wallet", address, "Wallet address")
                    }
                    title="Copy connected wallet address"
                  >
                    {copiedId === "wallet" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>Copy</span>
                  </Button>
                ) : null}
                <WalletControls />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 dark:border-[#283963] dark:bg-[#10182C]">
              <div>
                <p className="font-medium text-[#0F172A] dark:text-[#F1F5FC]">
                  Cross-Session Auth Status
                </p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  {isSessionVerified
                    ? "Verified via EIP-191 wallet signature."
                    : "Sign a gasless message to sync profile preferences."}
                </p>
              </div>
              {isSessionVerified ? (
                <div className="flex items-center gap-2">
                  <Badge variant="success">
                    <Check className="h-3 w-3" />
                    Verified
                  </Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void signOutWallet()}
                  >
                    Sign Out
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={!isConnected || isAuthenticating}
                  onClick={() => void signInWithWallet()}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {isAuthenticating ? "Signing…" : "Verify Wallet Session"}
                  </span>
                </Button>
              )}
            </div>

            {/* Quick QMS Testnet Wallet Params */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 dark:border-[#283963] dark:bg-[#10182C]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium text-[#0F172A] dark:text-[#F1F5FC]">
                  <Network
                    className="h-3.5 w-3.5 text-[#0D58F2] dark:text-[#67E8F9]"
                    aria-hidden="true"
                  />
                  <span>QMS Testnet Parameters</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void copyValue(
                        "rpc",
                        QMS_TESTNET.rpcUrl,
                        "QMS Testnet RPC URL"
                      )
                    }
                  >
                    {copiedId === "rpc" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>Copy RPC</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={addingNetwork || switchingNetwork}
                    onClick={() => void handleAddOrSwitchQmsNetwork()}
                  >
                    {addingNetwork || switchingNetwork ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Network className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isConnected && chainId !== QMS_TESTNET.chainId
                        ? "Switch Network"
                        : "Add QMS Testnet"}
                    </span>
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 sm:grid-cols-2">
                <span>Chain ID: {QMS_TESTNET.chainId}</span>
                <span>Currency: {QMS_TESTNET.nativeCurrency.symbol}</span>
                <span className="truncate sm:col-span-2">
                  HTTPS RPC: {QMS_TESTNET.rpcUrl}
                </span>
                <span className="truncate sm:col-span-2">
                  WebSocket: {QMS_TESTNET.wsRpcUrl}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Application & RPC Preferences */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings
                className="h-4 w-4 text-[#6D5DF6] dark:text-[#A78BFA]"
                aria-hidden="true"
              />
              <span>Application &amp; RPC Preferences</span>
            </CardTitle>
            <CardDescription>
              Configure optional backup RPC failover, theme appearance, and
              workspace behavior.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-display-name"
                  className="font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                >
                  Profile Label (optional)
                </label>
                <Input
                  id="settings-display-name"
                  maxLength={48}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. QMS Validator Node"
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="settings-backup-rpc"
                    className="font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                  >
                    Backup HTTPS RPC URL
                  </label>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0D58F2] dark:text-[#67E8F9]">
                    <Radio className="h-3 w-3" />
                    {rpcStatus} ({transportMode})
                    {head ? ` · ${head.latencyMs} ms` : ""}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="settings-backup-rpc"
                    value={backupInput}
                    onChange={(e) => setBackupInput(e.target.value)}
                    placeholder={QMS_TESTNET.rpcUrl}
                    className="flex-1 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={testingRpc}
                    onClick={() => void handleTestRpcEndpoint()}
                  >
                    {testingRpc ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Activity className="h-3.5 w-3.5" />
                    )}
                    <span>Test RPC</span>
                  </Button>
                </div>
                {rpcTestResult ? (
                  <p
                    className={`font-mono text-[11px] ${
                      rpcTestResult.startsWith("Healthy")
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {rpcTestResult}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 dark:border-[#283963] dark:bg-[#10182C]">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div>
                    <span className="font-medium text-[#0F172A] dark:text-slate-200">
                      Appearance theme
                    </span>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Switch between Light and Dark mode across QMS Pulse.
                    </p>
                  </div>
                  <ThemeToggle showLabels />
                </div>
                <label className="flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 dark:border-[#24345C]">
                  <span className="text-slate-700 dark:text-slate-200">
                    Compact wallet addresses
                  </span>
                  <input
                    type="checkbox"
                    checked={compactAddresses}
                    onChange={(e) => setCompactAddresses(e.target.checked)}
                    className="h-4 w-4 accent-[#0D58F2]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-slate-700 dark:text-slate-200">
                    Strategy unlock reminders
                  </span>
                  <input
                    type="checkbox"
                    checked={strategyAlerts}
                    onChange={(e) => setStrategyAlerts(e.target.checked)}
                    className="h-4 w-4 accent-[#0D58F2]"
                  />
                </label>
              </div>

              <Button type="submit" disabled={saving}>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? "Saving…" : "Save Preferences"}</span>
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Linked QMS Testnet Contracts */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Layers
                  className="h-4 w-4 text-[#0D58F2] dark:text-[#67E8F9]"
                  aria-hidden="true"
                />
                <span>Linked QMS Testnet Contracts</span>
              </CardTitle>
              <CardDescription>
                Active protocol contract addresses resolved from deployment
                environment variables or browser storage on Chain{" "}
                {QMS_TESTNET.chainId}.
              </CardDescription>
            </div>
            {hasLocalContractOverrides ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleClearLocalContracts}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Browser Cache</span>
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {linkedContracts.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 text-xs dark:border-[#24345C] dark:bg-[#10182C]"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                      {item.name}
                    </span>
                    <Badge
                      variant={item.address ? "success" : "secondary"}
                      className="text-[10px]"
                    >
                      {item.address
                        ? item.source === "env"
                          ? "Env Linked"
                          : "Browser Linked"
                        : "Not Linked"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {item.purpose}
                  </p>
                  {item.address ? (
                    <a
                      href={getExplorerAddressUrl(item.address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 pt-0.5 font-mono text-[11px] text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                    >
                      <span>{truncateHex(item.address, 8, 6)}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <p className="pt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      Deploy or paste address inside module
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 dark:border-[#24345C]">
                  <Link
                    href={item.appHref}
                    className="font-medium text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                  >
                    {item.appLabel} →
                  </Link>
                  {item.address ? (
                    <button
                      type="button"
                      onClick={() =>
                        void copyValue(item.id, item.address!, item.name)
                      }
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                    >
                      {copiedId === item.id ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>Copy</span>
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Official QMS Ecosystem & Resources */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Official QMS Resources</CardTitle>
          <CardDescription>
            Verified external destinations for QMS website, documentation,
            community channels, block explorer, faucet, and network status.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SidebarResourcesList variant="grid" />
        </CardContent>
      </Card>
    </div>
  );
}
