"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Radio, RefreshCw, X } from "lucide-react";
import { isValidRpcUrl, QMS_TESTNET } from "@/config/network";
import { formatDurationMs, formatRelativeTime } from "@/lib/format";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

export function RpcStatusButton() {
  const {
    rpcStatus,
    transportMode,
    wsConnected,
    wsError,
    head,
    rpcError,
    lastUpdatedAt,
    backupRpcUrl,
    setBackupRpcUrl,
    refreshHead,
  } = useQmsPulse();
  const { pushToast } = useToast();

  const [open, setOpen] = useState(false);
  const [backupInput, setBackupInput] = useState(backupRpcUrl ?? "");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const statusColor =
    rpcStatus === "connected"
      ? "text-emerald-400"
      : rpcStatus === "degraded"
        ? "text-amber-400"
        : rpcStatus === "connecting"
          ? "text-[#36C5D9]"
          : "text-red-400";

  const modeLabel =
    transportMode === "websocket"
      ? "WS Live"
      : transportMode === "backup"
        ? "Backup"
        : transportMode === "polling"
          ? "HTTPS"
          : "Offline";

  const statusText =
    rpcStatus === "offline"
      ? "RPC Offline"
      : head
        ? `#${head.latestBlockNumber.toLocaleString("en-US")}`
        : rpcStatus === "connecting"
          ? "Connecting…"
          : "Connected";

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await refreshHead();
      pushToast({
        title: "RPC refreshed",
        description: "Fetched latest QMS Testnet block and finality status.",
        variant: "success",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  function handleSaveBackup(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = backupInput.trim();
    if (!trimmed) {
      setBackupRpcUrl(null);
      setValidationError(null);
      pushToast({
        title: "Backup RPC cleared",
        variant: "info",
      });
      return;
    }
    if (!isValidRpcUrl(trimmed)) {
      setValidationError(
        "Enter a valid https:// URL (or http://localhost for local dev)."
      );
      return;
    }
    setValidationError(null);
    setBackupRpcUrl(trimmed);
    pushToast({
      title: "Backup RPC saved",
      description: trimmed,
      variant: "success",
    });
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setBackupInput(backupRpcUrl ?? "");
          setValidationError(null);
        }
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] shadow-xs transition-colors hover:border-[#0D58F2]/40 hover:bg-slate-50 dark:border-[#2B3D6B] dark:bg-[#16213E] dark:text-[#F1F5FC] dark:hover:bg-[#1C2A4D]"
          aria-label="Inspect QMS Testnet RPC status"
        >
          <span className="relative flex h-2 w-2">
            {rpcStatus === "connected" ? (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
            ) : null}
            <Radio className={`relative h-2 w-2 ${statusColor}`} aria-hidden="true" />
          </span>
          <span className="hidden font-mono text-[11px] font-semibold text-[#0D58F2] sm:inline">
            {modeLabel}
          </span>
          <span className="hidden text-slate-300 sm:inline">·</span>
          <span className="font-mono">{statusText}</span>
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm" />
        <Dialog.Content className="qms-glass qms-adaptive-surface fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 p-5 text-[#0F172A] shadow-2xl focus:outline-none dark:border-[#283963] dark:text-[#F1F5FC]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-base font-semibold text-[#0F172A]">
                QMS Testnet Connection
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-slate-600">
                WebSocket stream, HTTPS failover status, and configurable backup
                RPC.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close RPC modal">
                <X className="h-4 w-4" />
              </Button>
            </Dialog.Close>
          </div>

          <dl className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Transport</dt>
              <dd className="flex items-center gap-2">
                <Badge
                  variant={
                    wsConnected
                      ? "success"
                      : rpcStatus === "degraded"
                        ? "warning"
                        : rpcStatus === "offline"
                          ? "destructive"
                          : "cyan"
                  }
                >
                  {wsConnected
                    ? "WSS LIVE"
                    : rpcStatus === "offline"
                      ? "OFFLINE"
                      : "HTTPS POLLING"}
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Verified Chain ID</dt>
              <dd className="font-mono text-[#0F172A]">
                {head?.chainIdVerified
                  ? `${head.chainId} (${QMS_TESTNET.name})`
                  : "Pending verification"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">WebSocket RPC</dt>
              <dd className="max-w-[230px] truncate font-mono text-[#0F172A]">
                {QMS_TESTNET.wsRpcUrl}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">HTTPS Endpoint</dt>
              <dd className="max-w-[230px] truncate font-mono text-[#0F172A]">
                {head?.activeRpcUrl ?? QMS_TESTNET.rpcUrl}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Latest / Finalized</dt>
              <dd className="font-mono text-[#0F172A]">
                {head
                  ? `#${head.latestBlockNumber.toLocaleString("en-US")} / ${
                      head.finalizedBlockNumber !== null
                        ? `#${head.finalizedBlockNumber.toLocaleString("en-US")}`
                        : "—"
                    }`
                  : "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Latency / Updated</dt>
              <dd className="font-mono text-[#0F172A]">
                {head ? formatDurationMs(head.latencyMs) : "—"} ·{" "}
                {formatRelativeTime(lastUpdatedAt)}
              </dd>
            </div>
          </dl>

          {rpcError || wsError ? (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {rpcError ?? wsError}
            </p>
          ) : null}

          <form onSubmit={handleSaveBackup} className="mt-4 space-y-2">
            <label
              htmlFor="backup-rpc-input"
              className="block text-xs font-medium text-[#0F172A]"
            >
              Backup HTTPS RPC URL (optional failover)
            </label>
            <div className="flex gap-2">
              <Input
                id="backup-rpc-input"
                value={backupInput}
                onChange={(e) => setBackupInput(e.target.value)}
                placeholder="https://backup-rpc.example.org"
                className="font-mono text-xs"
              />
              <Button type="submit" variant="secondary" size="sm">
                Save
              </Button>
            </div>
            {validationError ? (
              <p className="text-xs text-red-600">{validationError}</p>
            ) : null}
          </form>

          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh Now</span>
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
