"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Coins,
  Copy,
  ExternalLink,
  FlaskConical,
  Loader2,
  Lock,
  Rocket,
  ShieldAlert,
} from "lucide-react";
import { isAddress, keccak256, toHex, type Address } from "viem";
import {
  useAccount,
  useBalance,
  usePublicClient,
  useWaitForTransactionReceipt,
  useWalletClient,
  useWriteContract,
} from "wagmi";
import { getExplorerAddressUrl, getExplorerTxUrl, QMS_TESTNET } from "@/config/network";
import {
  QMS_STRATEGY_CONTRACT_ADDRESS,
  QMS_STRATEGY_VAULT_ABI,
  QMS_STRATEGY_VAULT_BYTECODE,
  STRATEGY_CONTRACT_STORAGE_KEY,
} from "@/contracts/qmsStrategyVault";
import { formatQms, formatRelativeTime } from "@/lib/format";
import type { StrategyRecord } from "@/lib/persistence";
import { parseQmsAmountWei } from "@/lib/validation";
import { truncateHex } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FeatureHelpStrip } from "@/components/help/feature-help-strip";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/dashboard/empty-state";
import { WalletControls } from "@/components/wallet/wallet-controls";
import { useToast } from "@/components/ui/toast";

interface StrategyApiResponse {
  contractAddress: string | null;
  contractDeployed: boolean;
  records: StrategyRecord[];
}

interface OnChainStrategyPosition {
  strategyId: string;
  principal: string;
  lockDurationSeconds: number;
  startedAt: string;
  unlockAt: string;
  allocatedReward: string;
  withdrawn: boolean;
  termsHash: string;
}

const DURATION_PRESETS = [
  { label: "7 Days", days: 7 },
  { label: "30 Days", days: 30 },
  { label: "90 Days", days: 90 },
] as const;

export default function StrategyLabPage() {
  const { address, chainId, isConnected } = useAccount();
  const { data: balance, refetch: refetchBalance } = useBalance({
    address,
    chainId: QMS_TESTNET.chainId,
    query: { enabled: Boolean(address && chainId === QMS_TESTNET.chainId) },
  });
  const publicClient = usePublicClient({ chainId: QMS_TESTNET.chainId });
  const { data: walletClient } = useWalletClient({
    chainId: QMS_TESTNET.chainId,
  });
  const { pushToast } = useToast();

  const [savedContractAddress, setSavedContractAddress] =
    useState<Address | null>(QMS_STRATEGY_CONTRACT_ADDRESS);
  const [customAddressInput, setCustomAddressInput] = useState("");
  const [deployRateBps, setDeployRateBps] = useState("50");
  const [deploying, setDeploying] = useState(false);

  const [statusData, setStatusData] = useState<StrategyApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [amount, setAmount] = useState("1");
  const [durationDays, setDurationDays] = useState(30);
  const [termsNote, setTermsNote] = useState(
    "Standard QMS Time-Lock Strategy — principal unlocked after full lock duration."
  );
  const [showTermsReview, setShowTermsReview] = useState(false);

  const [fundAmount, setFundAmount] = useState("1");

  const [rewardPoolWei, setRewardPoolWei] = useState<bigint | null>(null);
  const [rewardBps30d, setRewardBps30d] = useState<bigint | null>(null);
  const [previewRewardWei, setPreviewRewardWei] = useState<bigint | null>(null);
  const [onChainPositions, setOnChainPositions] = useState<
    OnChainStrategyPosition[]
  >([]);
  const [pendingMeta, setPendingMeta] = useState<{
    lockDurationSeconds: number;
    termsSummary: string;
    rewardWei: string;
    unlockAtIso: string;
  } | null>(null);

  const {
    data: txHash,
    isPending: isWritingTx,
    error: writeError,
    writeContractAsync,
  } = useWriteContract();

  const { data: txReceipt, isLoading: isConfirmingTx } =
    useWaitForTransactionReceipt({
      hash: txHash,
      chainId: QMS_TESTNET.chainId,
      query: { enabled: Boolean(txHash) },
    });

  // Load any user-deployed contract override from localStorage when env var is unset
  useEffect(() => {
    if (QMS_STRATEGY_CONTRACT_ADDRESS || typeof window === "undefined") return;
    const stored = window.localStorage.getItem(STRATEGY_CONTRACT_STORAGE_KEY);
    if (stored && isAddress(stored)) {
      setSavedContractAddress(stored as Address);
    }
  }, []);

  const activeContractAddress =
    QMS_STRATEGY_CONTRACT_ADDRESS ?? savedContractAddress;

  const loadStrategyState = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (address) params.set("address", address);
      if (activeContractAddress) {
        params.set("contractAddress", activeContractAddress);
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/strategy${qs}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as StrategyApiResponse;
        setStatusData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [address, activeContractAddress]);

  useEffect(() => {
    void loadStrategyState();
  }, [loadStrategyState]);

  const contractDeployed = Boolean(
    statusData?.contractDeployed && activeContractAddress
  );

  const loadOnChainContractState = useCallback(async () => {
    if (!contractDeployed || !publicClient || !activeContractAddress) {
      setRewardPoolWei(null);
      setRewardBps30d(null);
      setPreviewRewardWei(null);
      setOnChainPositions([]);
      return;
    }

    try {
      const [pool, bps] = await Promise.all([
        publicClient.readContract({
          address: activeContractAddress,
          abi: QMS_STRATEGY_VAULT_ABI,
          functionName: "rewardPoolBalance",
        }),
        publicClient.readContract({
          address: activeContractAddress,
          abi: QMS_STRATEGY_VAULT_ABI,
          functionName: "rewardBpsPer30Days",
        }),
      ]);
      setRewardPoolWei(pool);
      setRewardBps30d(bps);

      let wei = 0n;
      try {
        wei = parseQmsAmountWei(amount);
      } catch {
        wei = 0n;
      }
      if (wei > 0n) {
        const preview = await publicClient.readContract({
          address: activeContractAddress,
          abi: QMS_STRATEGY_VAULT_ABI,
          functionName: "previewReward",
          args: [wei, BigInt(durationDays * 86_400)],
        });
        setPreviewRewardWei(preview);
      }

      if (address) {
        const ids = await publicClient.readContract({
          address: activeContractAddress,
          abi: QMS_STRATEGY_VAULT_ABI,
          functionName: "getOwnerStrategyIds",
          args: [address],
        });
        const items: OnChainStrategyPosition[] = [];
        for (const id of [...ids].reverse()) {
          const s = await publicClient.readContract({
            address: activeContractAddress,
            abi: QMS_STRATEGY_VAULT_ABI,
            functionName: "strategies",
            args: [id],
          });
          items.push({
            strategyId: id.toString(),
            principal: s[1].toString(),
            lockDurationSeconds: Number(s[2]),
            startedAt: new Date(Number(s[3]) * 1000).toISOString(),
            unlockAt: new Date(Number(s[4]) * 1000).toISOString(),
            allocatedReward: s[5].toString(),
            withdrawn: s[6],
            termsHash: s[7],
          });
        }
        setOnChainPositions(items);
      }
    } catch {
      // Leave unavailable if RPC read fails
    }
  }, [contractDeployed, publicClient, activeContractAddress, amount, durationDays, address]);

  useEffect(() => {
    void loadOnChainContractState();
  }, [loadOnChainContractState]);

  useEffect(() => {
    if (!txHash || !txReceipt || !address) return;
    let active = true;

    async function handleConfirmedTx() {
      if (pendingMeta && activeContractAddress) {
        try {
          const res = await fetch("/api/strategy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              walletAddress: address,
              contractAddress: activeContractAddress,
              lockDurationSeconds: pendingMeta.lockDurationSeconds,
              termsSummary: pendingMeta.termsSummary,
              depositTxHash: txHash,
              rewardWei: pendingMeta.rewardWei,
              unlockAtIso: pendingMeta.unlockAtIso,
            }),
          });
          if (res.ok && active) {
            setPendingMeta(null);
            setShowTermsReview(false);
          }
        } catch {
          // Non-blocking
        }
      }

      if (active) {
        void refetchBalance();
        pushToast({
          title: "Strategy transaction confirmed",
          description: "State synced with QMS Testnet.",
          variant: "success",
        });
        await Promise.all([loadStrategyState(), loadOnChainContractState()]);
      }
    }

    void handleConfirmedTx();
    return () => {
      active = false;
    };
  }, [
    txHash,
    txReceipt,
    pendingMeta,
    address,
    activeContractAddress,
    loadStrategyState,
    loadOnChainContractState,
    pushToast,
    refetchBalance,
  ]);

  const lockDurationSeconds = durationDays * 86_400;
  const unlockPreviewDate = new Date(
    Date.now() + lockDurationSeconds * 1000
  ).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  async function handleDeployVault() {
    if (!isConnected || !address || !walletClient) {
      pushToast({
        title: "Connect wallet first",
        description: "Connect MetaMask or Rabby on QMS Testnet (19480).",
        variant: "error",
      });
      return;
    }
    if (chainId !== QMS_TESTNET.chainId) {
      pushToast({
        title: "Wrong network",
        description: `Switch to ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}) first.`,
        variant: "error",
      });
      return;
    }
    if (!publicClient) return;

    const bpsNum = Number(deployRateBps);
    if (!Number.isInteger(bpsNum) || bpsNum < 0 || bpsNum > 2000) {
      pushToast({
        title: "Invalid reward rate",
        description: "Enter 0–2000 bps (e.g. 50 = 0.50% per 30 days).",
        variant: "error",
      });
      return;
    }

    setDeploying(true);
    try {
      const hash = await walletClient.deployContract({
        abi: QMS_STRATEGY_VAULT_ABI,
        bytecode: QMS_STRATEGY_VAULT_BYTECODE,
        args: [BigInt(bpsNum)],
        account: address,
      });

      pushToast({
        title: "Deployment submitted",
        description: "Waiting for QMS Testnet block confirmation…",
        variant: "info",
      });

      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (!receipt.contractAddress) {
        throw new Error("Deployment receipt did not return a contract address.");
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          STRATEGY_CONTRACT_STORAGE_KEY,
          receipt.contractAddress
        );
      }
      setSavedContractAddress(receipt.contractAddress);
      void refetchBalance();
      pushToast({
        title: "QmsStrategyVault Deployed",
        description: `Live at ${truncateHex(receipt.contractAddress)} on Chain 19480.`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Deployment failed",
        description:
          err instanceof Error ? err.message : "Could not deploy contract.",
        variant: "error",
      });
    } finally {
      setDeploying(false);
    }
  }

  async function handleConnectExistingContract(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = customAddressInput.trim();
    if (!isAddress(trimmed)) {
      pushToast({
        title: "Invalid address",
        description: "Enter a valid 0x contract address.",
        variant: "error",
      });
      return;
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STRATEGY_CONTRACT_STORAGE_KEY, trimmed);
    }
    setSavedContractAddress(trimmed as Address);
    setCustomAddressInput("");
    pushToast({
      title: "Verifying contract bytecode",
      description: `Checking ${truncateHex(trimmed)} on QMS Testnet…`,
      variant: "info",
    });
  }

  async function handleExecuteStrategy() {
    if (!contractDeployed || !activeContractAddress) return;
    if (!isConnected || !address || chainId !== QMS_TESTNET.chainId) {
      pushToast({
        title: "Wallet & network required",
        description: `Connect your wallet on ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}).`,
        variant: "error",
      });
      return;
    }

    let wei: bigint;
    try {
      wei = parseQmsAmountWei(amount);
    } catch (err) {
      pushToast({
        title: "Invalid amount",
        description: err instanceof Error ? err.message : "Check QMS amount.",
        variant: "error",
      });
      return;
    }

    if (balance && wei > balance.value) {
      pushToast({
        title: "Insufficient QMS balance",
        description: "Entered lock amount exceeds available testnet QMS.",
        variant: "error",
      });
      return;
    }

    const clientNonce = keccak256(
      toHex(`${address}:${Date.now()}:${wei.toString()}:${lockDurationSeconds}`)
    );

    setPendingMeta({
      lockDurationSeconds,
      termsSummary: termsNote.trim() || `${durationDays}-Day QMS Strategy Lock`,
      rewardWei: (previewRewardWei ?? 0n).toString(),
      unlockAtIso: new Date(
        Date.now() + lockDurationSeconds * 1000
      ).toISOString(),
    });

    await writeContractAsync({
      address: activeContractAddress,
      abi: QMS_STRATEGY_VAULT_ABI,
      functionName: "createStrategy",
      args: [BigInt(lockDurationSeconds), termsNote.trim(), clientNonce],
      value: wei,
      chainId: QMS_TESTNET.chainId,
    });
  }

  async function handleFundRewardPool() {
    if (!contractDeployed || !activeContractAddress || !address) return;
    let wei: bigint;
    try {
      wei = parseQmsAmountWei(fundAmount);
    } catch (err) {
      pushToast({
        title: "Invalid amount",
        description: err instanceof Error ? err.message : "Check amount.",
        variant: "error",
      });
      return;
    }
    await writeContractAsync({
      address: activeContractAddress,
      abi: QMS_STRATEGY_VAULT_ABI,
      functionName: "fundRewardPool",
      value: wei,
      chainId: QMS_TESTNET.chainId,
    });
  }

  async function handleWithdrawStrategy(strategyId: string) {
    if (!contractDeployed || !activeContractAddress) return;
    await writeContractAsync({
      address: activeContractAddress,
      abi: QMS_STRATEGY_VAULT_ABI,
      functionName: "withdrawStrategy",
      args: [BigInt(strategyId)],
      chainId: QMS_TESTNET.chainId,
    });
  }

  const mergedPositions =
    onChainPositions.length > 0
      ? onChainPositions
      : (statusData?.records ?? []).map((r) => ({
          strategyId: r.strategy_id ?? r.id,
          principal: r.amount_wei,
          lockDurationSeconds: r.lock_duration_seconds,
          startedAt: r.started_at,
          unlockAt: r.unlock_at,
          allocatedReward: r.reward_wei,
          withdrawn: r.status === "withdrawn",
          termsHash: r.terms_summary,
          txHash: r.deposit_tx_hash,
        }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#F1F5FC]">
            Strategy Lab
          </h2>
          <p className="text-sm text-[#94A3B8]">
            Create and track time-locked QMS strategies backed by verified
            smart contracts on {QMS_TESTNET.name}.
          </p>
        </div>

        <Badge
          variant={contractDeployed ? "success" : "warning"}
          className="w-fit font-mono text-[11px]"
        >
          {loading
            ? "Checking Contract…"
            : contractDeployed && activeContractAddress
              ? `Contract Live · ${truncateHex(activeContractAddress)}`
              : "Coming Soon · Contract Not Deployed"}
        </Badge>
      </div>

      {/* Honest Contract Deployment Boundary + 1-Click Real Wallet Deployment */}
      {!loading && !contractDeployed ? (
        <div
          role="status"
          className="space-y-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-xs text-amber-200"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div className="space-y-1">
              <p className="font-semibold text-[#F1F5FC]">
                Strategy Vault Contract Not Deployed on QMS Testnet
              </p>
              <p className="leading-relaxed text-[#CBD5E1]">
                On-chain strategy execution requires a verified{" "}
                <code>QmsStrategyVault</code> contract on {QMS_TESTNET.name}{" "}
                (Chain ID {QMS_TESTNET.chainId}). You can deploy it directly from
                your connected MetaMask/Rabby wallet below or connect an
                existing deployed contract address.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-amber-500/20 pt-4 md:grid-cols-2">
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#090E1B]/80 p-4">
              <p className="font-semibold text-[#F1F5FC]">
                Deploy QmsStrategyVault with Connected Wallet
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[11px] text-[#94A3B8]">
                  Reward Rate (bps / 30d):
                </label>
                <Input
                  value={deployRateBps}
                  onChange={(e) => setDeployRateBps(e.target.value)}
                  className="h-8 w-24 font-mono text-xs"
                />
                <span className="text-[11px] text-[#94A3B8]">
                  ({Number(deployRateBps || 0) / 100}%)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  disabled={deploying || !isConnected}
                  onClick={() => void handleDeployVault()}
                >
                  {deploying ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Deploying…</span>
                    </>
                  ) : (
                    <>
                      <Rocket className="h-3.5 w-3.5" />
                      <span>Deploy Strategy Contract</span>
                    </>
                  )}
                </Button>
                {!isConnected ? <WalletControls /> : null}
              </div>
            </div>

            <form
              onSubmit={handleConnectExistingContract}
              className="space-y-2.5 rounded-xl border border-white/10 bg-[#090E1B]/80 p-4"
            >
              <p className="font-semibold text-[#F1F5FC]">
                Or Connect Existing Deployed Contract
              </p>
              <div className="flex gap-2">
                <Input
                  value={customAddressInput}
                  onChange={(e) => setCustomAddressInput(e.target.value)}
                  placeholder="0x deployed QmsStrategyVault address…"
                  className="h-8 font-mono text-xs"
                />
                <Button type="submit" size="sm" variant="secondary">
                  Verify
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Create & Review Strategy Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FlaskConical
                className="h-4 w-4 text-[#36C5D9]"
                aria-hidden="true"
              />
              <span>Create QMS Lock Strategy</span>
            </CardTitle>
            <CardDescription>
              Review full lock duration, withdrawal rules, and contract-funded
              reward parameters before executing.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="strategy-amount"
                  className="text-xs font-medium text-[#F1F5FC]"
                >
                  Lock Amount (QMS)
                </label>
                {balance && chainId === QMS_TESTNET.chainId ? (
                  <span className="font-mono text-[11px] text-[#94A3B8]">
                    Available: {formatQms(balance.value, 4)} QMS
                  </span>
                ) : null}
              </div>
              <Input
                id="strategy-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setShowTermsReview(false);
                }}
                placeholder="1.0"
                className="font-mono text-sm"
              />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[#F1F5FC]">
                Lock Duration
              </span>
              <div className="grid grid-cols-3 gap-2">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => {
                      setDurationDays(preset.days);
                      setShowTermsReview(false);
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      durationDays === preset.days
                        ? "border-[#8665F7] bg-[#8665F7]/20 text-[#F1F5FC]"
                        : "border-white/[0.08] bg-[#090E1B]/70 text-[#94A3B8] hover:text-[#F1F5FC]"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="strategy-terms"
                className="text-xs font-medium text-[#F1F5FC]"
              >
                Strategy Terms Note
              </label>
              <Input
                id="strategy-terms"
                maxLength={200}
                value={termsNote}
                onChange={(e) => setTermsNote(e.target.value)}
                className="text-xs"
              />
            </div>

            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#090E1B]/75 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#F1F5FC]">
                  Strategy Terms Summary
                </span>
                <Badge variant="outline" className="text-[10px]">
                  No Guaranteed Yield
                </Badge>
              </div>
              <dl className="space-y-1.5 pt-1">
                <div className="flex justify-between">
                  <dt className="text-[#94A3B8]">Lock Period</dt>
                  <dd className="font-mono text-[#F1F5FC]">
                    {durationDays} days (unlocks ~{unlockPreviewDate})
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#94A3B8]">Withdrawal Rule</dt>
                  <dd className="text-[#CBD5E1]">
                    Principal unlocks strictly after unlock timestamp
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#94A3B8]">Reward Budget Source</dt>
                  <dd className="font-mono text-[#36C5D9]">
                    {contractDeployed && rewardPoolWei !== null
                      ? `${formatQms(rewardPoolWei, 4)} QMS funded`
                      : "Contract Not Deployed"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#94A3B8]">Contract Reward Preview</dt>
                  <dd className="font-mono text-[#F1F5FC]">
                    {contractDeployed && previewRewardWei !== null
                      ? `${formatQms(previewRewardWei, 6)} QMS (${
                          rewardBps30d
                            ? `${Number(rewardBps30d) / 100}% / 30d`
                            : "0%"
                        })`
                      : "Unavailable"}
                  </dd>
                </div>
              </dl>
            </div>

            {writeError ? (
              <p className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
                {writeError.message}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {!showTermsReview ? (
                <Button
                  type="button"
                  onClick={() => setShowTermsReview(true)}
                  disabled={!contractDeployed}
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {contractDeployed
                      ? "Review Terms & Lock QMS"
                      : "Unavailable (Awaiting Deployment)"}
                  </span>
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    onClick={() => void handleExecuteStrategy()}
                    disabled={
                      !contractDeployed || isWritingTx || isConfirmingTx
                    }
                  >
                    {isWritingTx || isConfirmingTx ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Executing On-Chain…</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Confirm Deposit &amp; Lock {amount} QMS</span>
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowTermsReview(false)}
                  >
                    Cancel
                  </Button>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Contract & Reward Pool Management */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contract &amp; Risk Boundary</CardTitle>
            <CardDescription>
              Direct verification status of the Strategy Vault on Chain{" "}
              {QMS_TESTNET.chainId}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#090E1B]/75 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#94A3B8]">Contract Address</span>
                {activeContractAddress ? (
                  <div className="flex items-center gap-1.5">
                    <a
                      href={getExplorerAddressUrl(activeContractAddress)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[#36C5D9] hover:underline"
                    >
                      <span>{truncateHex(activeContractAddress)}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(activeContractAddress);
                        pushToast({ title: "Contract address copied", variant: "info" });
                      }}
                      aria-label="Copy contract address"
                      className="text-[#94A3B8] hover:text-white"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <span className="font-mono text-[#F1F5FC]">Not Configured</span>
                )}
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#94A3B8]">Bytecode Verified</span>
                <span
                  className={`font-mono ${
                    contractDeployed ? "text-emerald-400" : "text-amber-300"
                  }`}
                >
                  {contractDeployed ? "Yes (On-Chain)" : "No"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#94A3B8]">Token Minting</span>
                <span className="font-mono text-[#CBD5E1]">Disabled</span>
              </div>
            </div>

            {contractDeployed ? (
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#101729] p-3.5">
                <p className="flex items-center gap-1.5 font-semibold text-[#F1F5FC]">
                  <Coins className="h-3.5 w-3.5 text-[#36C5D9]" />
                  <span>Fund Strategy Reward Pool (Optional)</span>
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Deposit QMS into the pre-funded pool so new locks receive real
                  contract-allocated rewards.
                </p>
                <div className="flex gap-2">
                  <Input
                    inputMode="decimal"
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value)}
                    placeholder="1.0 QMS"
                    className="h-8 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isWritingTx || isConfirmingTx || !isConnected}
                    onClick={() => void handleFundRewardPool()}
                  >
                    Fund Pool
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="flex items-start gap-2 rounded-xl border border-white/[0.07] bg-[#101729] p-3.5 text-[#94A3B8]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#36C5D9]" />
              <p className="leading-relaxed">
                Rewards are strictly capped by the on-chain{" "}
                <code>rewardPoolBalance</code>. QMS Pulse never fabricates APY
                rates or historical strategy profits.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Performance Tracker */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock
              className="h-4 w-4 text-[#A78BFA]"
              aria-hidden="true"
            />
            <span>Strategy Performance Tracker</span>
          </CardTitle>
          <CardDescription>
            Live on-chain locked QMS positions, unlock schedule, and verified
            history for your connected wallet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!isConnected || !address ? (
            <EmptyState
              icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
              title="Connect wallet to view active strategies"
              description="Your locked QMS strategies, unlock dates, and transaction hashes appear here once created."
            />
          ) : mergedPositions.length === 0 ? (
            <EmptyState
              icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
              title="No active or historical strategies"
              description={
                contractDeployed
                  ? "Create your first QMS lock strategy above to track it here."
                  : "Deploy or connect QmsStrategyVault above to lock testnet QMS."
              }
            />
          ) : (
            <div className="space-y-3">
              {mergedPositions.map((item) => {
                const unlocked = Date.parse(item.unlockAt) <= Date.now();
                const txLink =
                  "txHash" in item && typeof item.txHash === "string"
                    ? item.txHash
                    : null;
                return (
                  <div
                    key={item.strategyId}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#090E1B]/70 p-4 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[#F1F5FC]">
                          {formatQms(item.principal, 4)} QMS
                        </span>
                        <Badge
                          variant={
                            item.withdrawn
                              ? "success"
                              : unlocked
                                ? "cyan"
                                : "warning"
                          }
                          className="text-[10px]"
                        >
                          {item.withdrawn
                            ? "withdrawn"
                            : unlocked
                              ? "unlocked"
                              : "locked"}
                        </Badge>
                      </div>
                      <p className="text-[#CBD5E1]">{item.termsHash}</p>
                      <p className="font-mono text-[11px] text-[#94A3B8]">
                        Started {formatRelativeTime(item.startedAt)} · Unlocks{" "}
                        {new Date(item.unlockAt).toLocaleDateString("en-US")} ·
                        Allocated Reward:{" "}
                        {formatQms(item.allocatedReward, 6)} QMS
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {txLink ? (
                        <a
                          href={getExplorerTxUrl(txLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[#36C5D9] hover:underline"
                        >
                          <span>{truncateHex(txLink, 6, 4)}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                      {!item.withdrawn && unlocked && contractDeployed ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isWritingTx || isConfirmingTx}
                          onClick={() =>
                            void handleWithdrawStrategy(item.strategyId)
                          }
                        >
                          Withdraw
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <FeatureHelpStrip featureIds={["strategy"]} />
    </div>
  );
}
