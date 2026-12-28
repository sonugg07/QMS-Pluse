"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider, useAccount, useSignMessage } from "wagmi";
import { isValidRpcUrl, QMS_TESTNET } from "@/config/network";
import { createQmsWagmiConfig } from "@/config/wagmi";
import {
  fetchChainHeadSnapshot,
  type ChainHeadSnapshot,
} from "@/lib/rpc";
import { ToastProvider } from "@/components/ui/toast";

const BACKUP_RPC_STORAGE_KEY = "qms_pulse_backup_rpc";

export type RpcStatus = "connecting" | "connected" | "degraded" | "offline";
export type TransportMode = "websocket" | "polling" | "backup" | "offline";

export interface QmsPulseContextValue {
  rpcStatus: RpcStatus;
  transportMode: TransportMode;
  wsConnected: boolean;
  wsError: string | null;
  head: ChainHeadSnapshot | null;
  rpcError: string | null;
  lastUpdatedAt: string | null;
  backupRpcUrl: string | null;
  setBackupRpcUrl: (url: string | null) => void;
  refreshHead: () => Promise<void>;
  authenticatedAddress: string | null;
  isAuthenticating: boolean;
  authError: string | null;
  signInWithWallet: () => Promise<boolean>;
  signOutWallet: () => Promise<void>;
}

const QmsPulseContext = createContext<QmsPulseContextValue | null>(null);

export function useQmsPulse(): QmsPulseContextValue {
  const ctx = useContext(QmsPulseContext);
  if (!ctx) {
    throw new Error("useQmsPulse must be used within Web3Provider.");
  }
  return ctx;
}

function QmsRuntimeController({
  backupRpcUrl,
  setBackupRpcUrl,
  children,
}: {
  backupRpcUrl: string | null;
  setBackupRpcUrl: (url: string | null) => void;
  children: ReactNode;
}) {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();

  const [rpcStatus, setRpcStatus] = useState<RpcStatus>("connecting");
  const [wsConnected, setWsConnected] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [head, setHead] = useState<ChainHeadSnapshot | null>(null);
  const [rpcError, setRpcError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const [authenticatedAddress, setAuthenticatedAddress] = useState<string | null>(
    null
  );
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const wsConnectedRef = useRef(false);

  const refreshHead = useCallback(async () => {
    try {
      const snapshot = await fetchChainHeadSnapshot(backupRpcUrl);
      setHead(snapshot);
      setRpcError(null);
      setLastUpdatedAt(snapshot.fetchedAt);
      setRpcStatus(snapshot.usedBackup ? "degraded" : "connected");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to reach QMS Testnet RPC.";
      setRpcError(msg);
      if (!wsConnectedRef.current) {
        setRpcStatus("offline");
      }
    }
  }, [backupRpcUrl]);

  // WebSocket real-time newHeads subscription with safe reconnect + polling fallback
  useEffect(() => {
    void refreshHead();

    let disposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connectWebSocket = () => {
      if (
        disposed ||
        typeof window === "undefined" ||
        typeof WebSocket === "undefined"
      ) {
        return;
      }

      try {
        ws = new WebSocket(QMS_TESTNET.wsRpcUrl);
      } catch {
        setWsConnected(false);
        wsConnectedRef.current = false;
        setWsError("WebSocket initialization failed; using HTTPS polling.");
        return;
      }

      ws.onopen = () => {
        if (disposed || !ws) return;
        attempt = 0;
        setWsConnected(true);
        wsConnectedRef.current = true;
        setWsError(null);
        setRpcStatus("connected");
        ws.send(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "eth_subscribe",
            params: ["newHeads"],
          })
        );
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(String(event.data)) as {
            method?: string;
            params?: {
              result?: {
                number?: string;
                timestamp?: string;
                difficulty?: string;
              };
            };
          };
          const header = msg.params?.result;
          if (msg.method === "eth_subscription" && header?.number) {
            const blockNum = BigInt(header.number);
            const blockTsMs = header.timestamp
              ? Number(BigInt(header.timestamp)) * 1000
              : Date.now();
            const nowIso = new Date().toISOString();

            setHead((prev) =>
              prev
                ? {
                    ...prev,
                    latestBlockNumber: blockNum,
                    latestBlockTimestamp: blockTsMs,
                    fetchedAt: nowIso,
                  }
                : {
                    chainId: QMS_TESTNET.chainId,
                    chainIdVerified: true,
                    latestBlockNumber: blockNum,
                    latestBlockTimestamp: blockTsMs,
                    latestTxCount: 0,
                    finalizedBlockNumber: null,
                    finalityLagBlocks: null,
                    gasPriceWei: 0n,
                    difficulty: header.difficulty ? BigInt(header.difficulty) : null,
                    activeRpcUrl: QMS_TESTNET.wsRpcUrl,
                    usedBackup: false,
                    latencyMs: 0,
                    fetchedAt: nowIso,
                  }
            );
            setLastUpdatedAt(nowIso);
            setRpcError(null);
            setRpcStatus("connected");
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        if (disposed) return;
        setWsError("WebSocket stream interrupted; using HTTPS polling fallback.");
      };

      ws.onclose = () => {
        if (disposed) return;
        setWsConnected(false);
        wsConnectedRef.current = false;
        const delayMs = Math.min(15_000, 2_000 * Math.pow(2, attempt));
        attempt += 1;
        reconnectTimer = setTimeout(connectWebSocket, delayMs);
      };
    };

    connectWebSocket();

    // Poll every 15s when WS is disconnected, or 30s light sync for finalized/gas when WS is live
    const pollTimer = setInterval(() => {
      void refreshHead();
    }, wsConnectedRef.current ? 30_000 : 15_000);

    return () => {
      disposed = true;
      wsConnectedRef.current = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(pollTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [refreshHead]);

  // Restore wallet-authenticated session cookie on mount / address change
  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { address?: string | null };
        if (!active) return;
        const sessionAddr = data.address?.toLowerCase() ?? null;
        if (
          sessionAddr &&
          address &&
          sessionAddr === address.toLowerCase()
        ) {
          setAuthenticatedAddress(data.address ?? null);
        } else if (!isConnected) {
          setAuthenticatedAddress(sessionAddr);
        } else {
          if (sessionAddr) {
            void fetch("/api/auth/session", { method: "DELETE" }).catch(
              () => {}
            );
          }
          setAuthenticatedAddress(null);
        }
      } catch {
        // Session endpoint unavailable
      }
    }
    void checkSession();
    return () => {
      active = false;
    };
  }, [address, isConnected]);

  const signInWithWallet = useCallback(async (): Promise<boolean> => {
    if (!address) {
      setAuthError("Connect your wallet first.");
      return false;
    }

    setIsAuthenticating(true);
    setAuthError(null);

    try {
      const nonceRes = await fetch("/api/auth/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const nonceData = (await nonceRes.json()) as {
        nonce?: string;
        message?: string;
        error?: string;
      };
      if (!nonceRes.ok || !nonceData.nonce || !nonceData.message) {
        throw new Error(nonceData.error || "Failed to generate sign-in nonce.");
      }

      const signature = await signMessageAsync({
        message: nonceData.message,
      });

      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          nonce: nonceData.nonce,
          message: nonceData.message,
          signature,
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        address?: string;
        error?: string;
      };
      if (!verifyRes.ok || !verifyData.address) {
        throw new Error(verifyData.error || "Signature verification failed.");
      }

      setAuthenticatedAddress(verifyData.address);
      return true;
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Wallet sign-in cancelled or failed."
      );
      return false;
    } finally {
      setIsAuthenticating(false);
    }
  }, [address, signMessageAsync]);

  const signOutWallet = useCallback(async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
    } finally {
      setAuthenticatedAddress(null);
      setAuthError(null);
    }
  }, []);

  const transportMode: TransportMode =
    rpcStatus === "offline"
      ? "offline"
      : head?.usedBackup
        ? "backup"
        : wsConnected
          ? "websocket"
          : "polling";

  const value = useMemo<QmsPulseContextValue>(
    () => ({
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
      authenticatedAddress,
      isAuthenticating,
      authError,
      signInWithWallet,
      signOutWallet,
    }),
    [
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
      authenticatedAddress,
      isAuthenticating,
      authError,
      signInWithWallet,
      signOutWallet,
    ]
  );

  return (
    <QmsPulseContext.Provider value={value}>
      {children}
    </QmsPulseContext.Provider>
  );
}

export function Web3Provider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
            staleTime: 10_000,
          },
        },
      })
  );

  const [backupRpcUrl, setBackupRpcState] = useState<string | null>(
    QMS_TESTNET.backupRpcUrl
  );

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(BACKUP_RPC_STORAGE_KEY);
      if (stored && isValidRpcUrl(stored)) {
        setBackupRpcState(stored);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setBackupRpcUrl = useCallback((url: string | null) => {
    const trimmed = url?.trim() || null;
    if (trimmed && !isValidRpcUrl(trimmed)) {
      return;
    }
    setBackupRpcState(trimmed);
    try {
      if (trimmed) {
        window.localStorage.setItem(BACKUP_RPC_STORAGE_KEY, trimmed);
      } else {
        window.localStorage.removeItem(BACKUP_RPC_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const wagmiConfig = useMemo(
    () => createQmsWagmiConfig(backupRpcUrl),
    [backupRpcUrl]
  );

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <QmsRuntimeController
            backupRpcUrl={backupRpcUrl}
            setBackupRpcUrl={setBackupRpcUrl}
          >
            {children}
          </QmsRuntimeController>
        </ToastProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
