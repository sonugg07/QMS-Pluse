"use client";

import { useEffect, useState } from "react";
import { Check, Radio, Save, Settings, ShieldCheck, Wallet } from "lucide-react";
import { useAccount } from "wagmi";
import { isValidRpcUrl, QMS_TESTNET } from "@/config/network";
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

export default function SettingsPage() {
  const { address, chainId, isConnected } = useAccount();
  const {
    authenticatedAddress,
    isAuthenticating,
    signInWithWallet,
    signOutWallet,
    backupRpcUrl,
    setBackupRpcUrl,
    rpcStatus,
    transportMode,
  } = useQmsPulse();
  const { pushToast } = useToast();

  const [displayName, setDisplayName] = useState("");
  const [backupInput, setBackupInput] = useState(backupRpcUrl ?? "");
  const [compactAddresses, setCompactAddresses] = useState(true);
  const [strategyAlerts, setStrategyAlerts] = useState(true);
  const [saving, setSaving] = useState(false);

  const isSessionVerified =
    Boolean(address && authenticatedAddress) &&
    address!.toLowerCase() === authenticatedAddress!.toLowerCase();

  useEffect(() => {
    setBackupInput(backupRpcUrl ?? "");
  }, [backupRpcUrl]);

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
          "Sign in with your wallet signature below to sync preferences across devices.",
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
          Settings
        </h2>
        <p className="text-sm text-slate-600">
          Manage wallet authentication, backup RPC failover, and application
          preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Wallet & Session Auth */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="h-4 w-4 text-[#0D58F2]" aria-hidden="true" />
              <span>Wallet &amp; Session Authentication</span>
            </CardTitle>
            <CardDescription>
              Wallet signature verification uses single-use nonces with zero
              private key storage.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5">
              <div>
                <p className="font-medium text-[#0F172A]">Connection Status</p>
                <p className="mt-0.5 font-mono text-slate-500">
                  {isConnected && address
                    ? `${address} · Chain ${chainId ?? "—"}`
                    : "Wallet disconnected"}
                </p>
              </div>
              <WalletControls />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5">
              <div>
                <p className="font-medium text-[#0F172A]">
                  Cross-Session Auth Status
                </p>
                <p className="mt-0.5 text-slate-500">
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
          </CardContent>
        </Card>

        {/* Application & RPC Preferences */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings className="h-4 w-4 text-[#6D5DF6]" aria-hidden="true" />
              <span>Application &amp; RPC Preferences</span>
            </CardTitle>
            <CardDescription>
              Configure optional backup RPC failover and workspace behavior.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-display-name"
                  className="font-medium text-[#0F172A]"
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
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="settings-backup-rpc"
                    className="font-medium text-[#0F172A]"
                  >
                    Backup HTTPS RPC URL
                  </label>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0D58F2]">
                    <Radio className="h-3 w-3" />
                    {rpcStatus} ({transportMode})
                  </span>
                </div>
                <Input
                  id="settings-backup-rpc"
                  value={backupInput}
                  onChange={(e) => setBackupInput(e.target.value)}
                  placeholder={QMS_TESTNET.rpcUrl}
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div>
                    <span className="text-slate-700">Appearance theme</span>
                    <p className="text-[11px] text-slate-500">
                      Switch between Light and Dark mode across QMS Pulse.
                    </p>
                  </div>
                  <ThemeToggle showLabels />
                </div>
                <label className="flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2">
                  <span className="text-slate-700">Compact wallet addresses</span>
                  <input
                    type="checkbox"
                    checked={compactAddresses}
                    onChange={(e) => setCompactAddresses(e.target.checked)}
                    className="h-4 w-4 accent-[#0D58F2]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">Strategy unlock reminders</span>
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

      {/* Official QMS Links */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Official QMS Resources</CardTitle>
          <CardDescription>
            Direct external destinations for QMS documentation, explorer,
            faucet, and status.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SidebarResourcesList />
        </CardContent>
      </Card>
    </div>
  );
}
