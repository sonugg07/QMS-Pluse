"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  Loader2,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { keccak256, toHex } from "viem";
import {
  useAccount,
  useBalance,
  usePublicClient,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { getExplorerTxUrl, QMS_TESTNET } from "@/config/network";
import {
  QMS_STRATEGY_CONTRACT_ADDRESS,
  QMS_STRATEGY_VAULT_ABI,
} from "@/contracts/qmsStrategyVault";
import { formatQms, formatRelativeTime } from "@/lib/format";
import type { StrategyRecord } from "@/lib/persistence";
import { parseQmsAmountWei } from "@/lib/validation";
import { truncateHex } from "@/lib/utils";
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

interface StrategyApiResponse {
  contractAddress: string | null;
  contractDeployed: boolean;
  records: StrategyRecord[];
}

const DURATION_PRESETS = [
  { label: "7 Days", days: 7 },
  { label: "30 Days", days: 30 },
  { label: "90 Days", days: 90 },
] as const;

export default function StrategyLabPage() {
  const { address, chainId, isConnected } = useAccount();
  const { data: balance } = useBalance({
    address,
    chainId: QMS_TESTNET.chainId,
    query: { enabled: Boolean(address && chainId === QMS_TESTNET.chainId) },
  });
  const publicClient = usePublicClient({ chainId: QMS_TESTNET.chainId });
  const { pushToast } = useToast();

  const [statusData, setStatusData] = useState<StrategyApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [amount, setAmount] = useState("1");
  const [durationDays, setDurationDays] = useState(30);
  const [termsNote, setTermsNote] = useState(
    "Standard QMS Time-Lock Strategy — principal unlocked after full lock duration."
  );
  const [showTermsReview, setShowTermsReview] = useState(false);

  // Real contract-read state (populated strictly from deployed QmsStrategyVault)
  const [rewardPoolWei, setRewardPoolWei] = useState<bigint | null>(null);
  const [rewardBps30d, setRewardBps30d] = useState<bigint | null>(null);
  const [previewRewardWei, setPreviewRewardWei] = useState<bigint | null>(null);
  const [pendingMeta, setPendingMeta] = useState<{
    lockDurationSeconds: number;
    termsSummary: string;
    rewardWei: string;
    unlockAtIso: string;
  } | null>(null);

  const {
    data: depositTxHash,
    isPending: isWritingTx,
    error: writeError,
    writeContractAsync,
  } = useWriteContract();

  const { data: depositReceipt, isLoading: isConfirmingDeposit } =
    useWaitForTransactionReceipt({
      hash: depositTxHash,
      chainId: QMS_TESTNET.chainId,
      query: { enabled: Boolean(depositTxHash) },
    });

  const loadStrategyState = useCallback(async () => {
    setLoading(true);
    try {
      const qs = address ? `?address=${encodeURIComponent(address)}` : "";
      const res = await fetch(`/api/strategy${qs}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as StrategyApiResponse;
        setStatusData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void loadStrategyState();
  }, [loadStrategyState]);

  const contractDeployed = Boolean(
    statusData?.contractDeployed && QMS_STRATEGY_CONTRACT_ADDRESS
  );

  // Query live contract parameters ONLY when deployed bytecode is verified
  useEffect(() => {
    if (!contractDeployed || !publicClient || !QMS_STRATEGY_CONTRACT_ADDRESS) {
      setRewardPoolWei(null);
      setRewardBps30d(null);
      setPreviewRewardWei(null);
      return;
    }

    let active = true;
    async function fetchContractParams() {
      try {
        const [pool, bps] = await Promise.all([
          publicClient!.readContract({
            address: QMS_STRATEGY_CONTRACT_ADDRESS!,
            abi: QMS_STRATEGY_VAULT_ABI,
            functionName: "rewardPoolBalance",
          }),
          publicClient!.readContract({
            address: QMS_STRATEGY_CONTRACT_ADDRESS!,
            abi: QMS_STRATEGY_VAULT_ABI,
            functionName: "rewardBpsPer30Days",
          }),
        ]);
        if (active) {
          setRewardPoolWei(pool);
          setRewardBps30d(bps);
        }

        let wei = 0n;
        try {
          wei = parseQmsAmountWei(amount);
        } catch {
          wei = 0n;
        }
        if (wei > 0n) {
          const preview = await publicClient!.readContract({
            address: QMS_STRATEGY_CONTRACT_ADDRESS!,
            abi: QMS_STRATEGY_VAULT_ABI,
            functionName: "previewReward",
            args: [wei, BigInt(durationDays * 86_400)],
          });
          if (active) setPreviewRewardWei(preview);
        }
      } catch {
        // Leave null if RPC read fails
      }
    }
    void fetchContractParams();
    return () => {
      active = false;
    };
  }, [contractDeployed, publicClient, amount, durationDays]);

  useEffect(() => {
    if (!depositTxHash || !depositReceipt || !pendingMeta || !address) return;
    let active = true;

    async function persistStrategyLock() {
      try {
        const res = await fetch("/api/strategy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            walletAddress: address,
            lockDurationSeconds: pendingMeta!.lockDurationSeconds,
            termsSummary: pendingMeta!.termsSummary,
            depositTxHash,
            rewardWei: pendingMeta!.rewardWei,
            unlockAtIso: pendingMeta!.unlockAtIso,
          }),
        });
        if (res.ok && active) {
          setPendingMeta(null);
          setShowTermsReview(false);
          pushToast({
            title: "Strategy lock confirmed",
            description: "QMS deposited and locked on-chain.",
            variant: "success",
          });
          await loadStrategyState();
        }
      } catch {
        // Non-blocking; tx itself is on-chain
      }
    }

    void persistStrategyLock();
    return () => {
      active = false;
    };
  }, [depositTxHash, depositReceipt, pendingMeta, address, loadStrategyState, pushToast]);

  const lockDurationSeconds = durationDays * 86_400;
  const unlockPreviewDate = new Date(
    Date.now() + lockDurationSeconds * 1000
  ).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  async function handleExecuteStrategy() {
    if (!contractDeployed || !QMS_STRATEGY_CONTRACT_ADDRESS) {
      pushToast({
        title: "Contract not deployed",
        description:
          "Strategy execution requires a deployed QmsStrategyVault contract on QMS Testnet.",
        variant: "error",
      });
      return;
    }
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
      address: QMS_STRATEGY_CONTRACT_ADDRESS,
      abi: QMS_STRATEGY_VAULT_ABI,
      functionName: "createStrategy",
      args: [BigInt(lockDurationSeconds), termsNote.trim(), clientNonce],
      value: wei,
      chainId: QMS_TESTNET.chainId,
    });
  }

  async function handleWithdrawStrategy(strategyId: string) {
    if (!contractDeployed || !QMS_STRATEGY_CONTRACT_ADDRESS) return;
    await writeContractAsync({
      address: QMS_STRATEGY_CONTRACT_ADDRESS,
      abi: QMS_STRATEGY_VAULT_ABI,
      functionName: "withdrawStrategy",
      args: [BigInt(strategyId)],
      chainId: QMS_TESTNET.chainId,
    });
  }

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
            : contractDeployed
              ? `Contract Live · ${truncateHex(QMS_STRATEGY_CONTRACT_ADDRESS!)}`
              : "Coming Soon · Contract Not Deployed"}
        </Badge>
      </div>

      {/* Honest Contract Deployment Boundary */}
      {!loading && !contractDeployed ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div className="space-y-1">
            <p className="font-semibold text-[#F1F5FC]">
              Strategy Vault Contract Not Deployed on QMS Testnet
            </p>
            <p className="leading-relaxed text-[#CBD5E1]">
              On-chain strategy execution is disabled until{" "}
              <code>contracts/src/QmsStrategyVault.sol</code> is deployed to{" "}
              {QMS_TESTNET.name} (Chain ID {QMS_TESTNET.chainId}) and configured
              in <code>NEXT_PUBLIC_STRATEGY_CONTRACT_ADDRESS</code>. QMS Pulse
              never simulates fake deposits, APYs, or strategy returns.
            </p>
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

            {/* Terms Preview Box */}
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
                          rewardBps30d ? `${Number(rewardBps30d) / 100}% / 30d` : "0%"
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
                      !contractDeployed || isWritingTx || isConfirmingDeposit
                    }
                  >
                    {isWritingTx || isConfirmingDeposit ? (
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

        {/* Contract & Safety Parameters */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contract &amp; Risk Boundary</CardTitle>
            <CardDescription>
              Direct verification status of the Strategy Vault on Chain{" "}
              {QMS_TESTNET.chainId}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-xl border border-white/[0.08] bg-[#090E1B]/75 p-3.5 space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-[#94A3B8]">Contract Address</span>
                <span className="font-mono text-[#F1F5FC]">
                  {QMS_STRATEGY_CONTRACT_ADDRESS
                    ? truncateHex(QMS_STRATEGY_CONTRACT_ADDRESS)
                    : "Not Configured"}
                </span>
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

            <div className="flex items-start gap-2 rounded-xl border border-white/[0.07] bg-[#101729] p-3.5 text-[#94A3B8]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#36C5D9]" />
              <p className="leading-relaxed">
                Rewards (if funded by the protocol treasury) are strictly capped
                by the on-chain <code>rewardPoolBalance</code>. QMS Pulse never
                fabricates APY rates or historical strategy profits.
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
            Real locked QMS positions, unlock schedule, and verified deposit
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
          ) : (statusData?.records ?? []).length === 0 ? (
            <EmptyState
              icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
              title="No active or historical strategies"
              description={
                contractDeployed
                  ? "Create your first QMS lock strategy above to track it here."
                  : "Strategy locks will appear here once QmsStrategyVault is deployed on QMS Testnet."
              }
            />
          ) : (
            <div className="space-y-3">
              {(statusData?.records ?? []).map((item) => {
                const unlocked = Date.parse(item.unlock_at) <= Date.now();
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#090E1B]/70 p-4 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[#F1F5FC]">
                          {formatQms(item.amount_wei, 4)} QMS
                        </span>
                        <Badge
                          variant={
                            item.status === "withdrawn"
                              ? "success"
                              : unlocked
                                ? "cyan"
                                : "warning"
                          }
                          className="text-[10px]"
                        >
                          {item.status}
                        </Badge>
                      </div>
                      <p className="text-[#CBD5E1]">{item.terms_summary}</p>
                      <p className="font-mono text-[11px] text-[#94A3B8]">
                        Started {formatRelativeTime(item.started_at)} · Unlocks{" "}
                        {new Date(item.unlock_at).toLocaleDateString("en-US")} ·
                        Allocated Reward: {formatQms(item.reward_wei, 6)} QMS
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={getExplorerTxUrl(item.deposit_tx_hash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[#36C5D9] hover:underline"
                      >
                        <span>{truncateHex(item.deposit_tx_hash, 6, 4)}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {item.status === "active" &&
                      unlocked &&
                      item.strategy_id &&
                      contractDeployed ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            void handleWithdrawStrategy(item.strategy_id!)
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
    </div>
  );
}
