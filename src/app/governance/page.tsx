"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  ExternalLink,
  Loader2,
  ShieldAlert,
  Vote,
} from "lucide-react";
import {
  useAccount,
  usePublicClient,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { getExplorerTxUrl, QMS_TESTNET } from "@/config/network";
import {
  QMS_GOVERNANCE_CONTRACT_ADDRESS,
  QMS_GOVERNANCE_REWARDS_ABI,
} from "@/contracts/qmsGovernanceRewards";
import { formatQms, formatRelativeTime } from "@/lib/format";
import type { GovernanceActivityRecord } from "@/lib/persistence";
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
import { EmptyState } from "@/components/dashboard/empty-state";
import { useToast } from "@/components/ui/toast";

interface OnChainProposal {
  id: number;
  title: string;
  description: string;
  startTime: number;
  endTime: number;
  snapshotBlock: bigint;
  forVotes: bigint;
  againstVotes: bigint;
  abstainVotes: bigint;
  hasVoted: boolean;
}

interface GovernanceApiResponse {
  contractAddress: string | null;
  contractDeployed: boolean;
  history: GovernanceActivityRecord[];
}

export default function GovernanceRewardsPage() {
  const { address, chainId, isConnected } = useAccount();
  const publicClient = usePublicClient({ chainId: QMS_TESTNET.chainId });
  const { pushToast } = useToast();

  const [govApi, setGovApi] = useState<GovernanceApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Live contract data (populated strictly when contractDeployed === true)
  const [proposals, setProposals] = useState<OnChainProposal[]>([]);
  const [votingPowerWei, setVotingPowerWei] = useState<bigint | null>(null);
  const [rewardPoolWei, setRewardPoolWei] = useState<bigint | null>(null);
  const [claimableWei, setClaimableWei] = useState<bigint | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    actionType: "vote" | "claim";
    proposalId?: string;
    support?: number;
    amountWei?: string;
  } | null>(null);

  const {
    data: txHash,
    isPending: isSigning,
    error: txError,
    writeContractAsync,
  } = useWriteContract();

  const { data: receipt, isLoading: isConfirming } =
    useWaitForTransactionReceipt({
      hash: txHash,
      chainId: QMS_TESTNET.chainId,
      query: { enabled: Boolean(txHash) },
    });

  const loadGovernanceApi = useCallback(async () => {
    setLoading(true);
    try {
      const qs = address ? `?address=${encodeURIComponent(address)}` : "";
      const res = await fetch(`/api/governance${qs}`, { cache: "no-store" });
      if (res.ok) {
        setGovApi((await res.json()) as GovernanceApiResponse);
      }
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void loadGovernanceApi();
  }, [loadGovernanceApi]);

  const contractDeployed = Boolean(
    govApi?.contractDeployed && QMS_GOVERNANCE_CONTRACT_ADDRESS
  );

  const loadOnChainGovernance = useCallback(async () => {
    if (
      !contractDeployed ||
      !publicClient ||
      !QMS_GOVERNANCE_CONTRACT_ADDRESS
    ) {
      setProposals([]);
      setVotingPowerWei(null);
      setRewardPoolWei(null);
      setClaimableWei(null);
      return;
    }

    try {
      const [nextId, pool] = await Promise.all([
        publicClient.readContract({
          address: QMS_GOVERNANCE_CONTRACT_ADDRESS,
          abi: QMS_GOVERNANCE_REWARDS_ABI,
          functionName: "nextProposalId",
        }),
        publicClient.readContract({
          address: QMS_GOVERNANCE_CONTRACT_ADDRESS,
          abi: QMS_GOVERNANCE_REWARDS_ABI,
          functionName: "rewardPoolBalance",
        }),
      ]);

      setRewardPoolWei(pool);

      if (address) {
        const [power, claimable] = await Promise.all([
          publicClient.readContract({
            address: QMS_GOVERNANCE_CONTRACT_ADDRESS,
            abi: QMS_GOVERNANCE_REWARDS_ABI,
            functionName: "votingDepositBalance",
            args: [address],
          }),
          publicClient.readContract({
            address: QMS_GOVERNANCE_CONTRACT_ADDRESS,
            abi: QMS_GOVERNANCE_REWARDS_ABI,
            functionName: "claimableRewards",
            args: [address],
          }),
        ]);
        setVotingPowerWei(power);
        setClaimableWei(claimable);
      }

      const count = Math.min(20, Math.max(0, Number(nextId) - 1));
      const fetched: OnChainProposal[] = [];
      for (let i = count; i >= 1; i--) {
        const [prop, voted] = await Promise.all([
          publicClient.readContract({
            address: QMS_GOVERNANCE_CONTRACT_ADDRESS,
            abi: QMS_GOVERNANCE_REWARDS_ABI,
            functionName: "proposals",
            args: [BigInt(i)],
          }),
          address
            ? publicClient.readContract({
                address: QMS_GOVERNANCE_CONTRACT_ADDRESS,
                abi: QMS_GOVERNANCE_REWARDS_ABI,
                functionName: "hasVoted",
                args: [BigInt(i), address],
              })
            : Promise.resolve(false),
        ]);

        fetched.push({
          id: Number(prop[0]),
          title: prop[2],
          description: prop[3],
          startTime: Number(prop[4]),
          endTime: Number(prop[5]),
          snapshotBlock: prop[6],
          forVotes: prop[7],
          againstVotes: prop[8],
          abstainVotes: prop[9],
          hasVoted: Boolean(voted),
        });
      }
      setProposals(fetched);
    } catch {
      // Leave unavailable if contract call fails
    }
  }, [contractDeployed, publicClient, address]);

  useEffect(() => {
    void loadOnChainGovernance();
  }, [loadOnChainGovernance]);

  useEffect(() => {
    if (!txHash || !receipt || !pendingAction || !address) return;
    let active = true;

    async function persistGovernanceAction() {
      try {
        const res = await fetch("/api/governance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            walletAddress: address,
            actionType: pendingAction!.actionType,
            proposalId: pendingAction!.proposalId ?? null,
            support: pendingAction!.support ?? null,
            amountWei: pendingAction!.amountWei ?? "0",
            txHash,
          }),
        });
        if (res.ok && active) {
          setPendingAction(null);
          pushToast({
            title:
              pendingAction!.actionType === "vote"
                ? "Vote confirmed on-chain"
                : "Reward claimed",
            variant: "success",
          });
          await Promise.all([loadGovernanceApi(), loadOnChainGovernance()]);
        }
      } catch {
        // Non-blocking
      }
    }

    void persistGovernanceAction();
    return () => {
      active = false;
    };
  }, [
    txHash,
    receipt,
    pendingAction,
    address,
    loadGovernanceApi,
    loadOnChainGovernance,
    pushToast,
  ]);

  async function handleVote(proposalId: number, support: 0 | 1 | 2) {
    if (!contractDeployed || !QMS_GOVERNANCE_CONTRACT_ADDRESS) return;
    if (!isConnected || !address || chainId !== QMS_TESTNET.chainId) {
      pushToast({
        title: "Wallet required",
        description: `Connect wallet on ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}).`,
        variant: "error",
      });
      return;
    }

    setPendingAction({
      actionType: "vote",
      proposalId: String(proposalId),
      support,
    });

    await writeContractAsync({
      address: QMS_GOVERNANCE_CONTRACT_ADDRESS,
      abi: QMS_GOVERNANCE_REWARDS_ABI,
      functionName: "castVote",
      args: [BigInt(proposalId), support],
      chainId: QMS_TESTNET.chainId,
    });
  }

  async function handleClaimRewards() {
    if (
      !contractDeployed ||
      !QMS_GOVERNANCE_CONTRACT_ADDRESS ||
      !claimableWei ||
      claimableWei === 0n
    ) {
      return;
    }
    setPendingAction({
      actionType: "claim",
      amountWei: claimableWei.toString(),
    });
    await writeContractAsync({
      address: QMS_GOVERNANCE_CONTRACT_ADDRESS,
      abi: QMS_GOVERNANCE_REWARDS_ABI,
      functionName: "claimReward",
      chainId: QMS_TESTNET.chainId,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#F1F5FC]">
            Governance &amp; Rewards
          </h2>
          <p className="text-sm text-[#94A3B8]">
            Snapshot-verified community voting and treasury-funded participation
            rewards on {QMS_TESTNET.name}.
          </p>
        </div>

        <Badge
          variant={contractDeployed ? "success" : "warning"}
          className="w-fit font-mono text-[11px]"
        >
          {loading
            ? "Checking Contract…"
            : contractDeployed
              ? `Contract Live · ${truncateHex(QMS_GOVERNANCE_CONTRACT_ADDRESS!)}`
              : "Unavailable · Contract Not Deployed"}
        </Badge>
      </div>

      {!loading && !contractDeployed ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div className="space-y-1">
            <p className="font-semibold text-[#F1F5FC]">
              Governance &amp; Rewards Contract Not Deployed
            </p>
            <p className="leading-relaxed text-[#CBD5E1]">
              Deploy <code>contracts/src/QmsGovernanceRewards.sol</code> on{" "}
              {QMS_TESTNET.name} (Chain {QMS_TESTNET.chainId}) and set{" "}
              <code>NEXT_PUBLIC_GOVERNANCE_CONTRACT_ADDRESS</code> to activate
              live proposals, checkpoint voting, and reward claims. No fake
              proposals or synthetic reward balances are shown.
            </p>
          </div>
        </div>
      ) : null}

      {/* Voting Power + Participation Rewards Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase tracking-wider text-[#94A3B8]">
              Snapshot Voting Power
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-bold text-[#F1F5FC]">
              {contractDeployed && votingPowerWei !== null
                ? `${formatQms(votingPowerWei, 4)} QMS`
                : "Unavailable"}
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Checkpoint-staked power prevents last-minute balance swings.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase tracking-wider text-[#94A3B8]">
              Funded Reward Pool Budget
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-bold text-[#36C5D9]">
              {contractDeployed && rewardPoolWei !== null
                ? `${formatQms(rewardPoolWei, 4)} QMS`
                : "Unavailable"}
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Pre-funded budget only; unlimited token minting is disabled.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase tracking-wider text-[#94A3B8]">
              Your Eligible Rewards
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="font-mono text-2xl font-bold text-[#A78BFA]">
              {contractDeployed && claimableWei !== null
                ? `${formatQms(claimableWei, 6)} QMS`
                : "Unavailable"}
            </p>
            <Button
              type="button"
              size="sm"
              disabled={
                !contractDeployed ||
                !claimableWei ||
                claimableWei === 0n ||
                isSigning ||
                isConfirming
              }
              onClick={() => void handleClaimRewards()}
            >
              {isSigning || isConfirming ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Processing…</span>
                </>
              ) : (
                <>
                  <Award className="h-3.5 w-3.5" />
                  <span>
                    {contractDeployed ? "Claim Rewards" : "Coming Soon"}
                  </span>
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      </div>

      {txError ? (
        <p className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
          {txError.message}
        </p>
      ) : null}

      {/* Community Proposals */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Vote className="h-4 w-4 text-[#8665F7]" aria-hidden="true" />
            <span>Community Proposals</span>
          </CardTitle>
          <CardDescription>
            Live proposals read directly from the deployed governance contract.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!contractDeployed ? (
            <EmptyState
              icon={<Vote className="h-5 w-5" aria-hidden="true" />}
              title="Proposals unavailable until contract deployment"
              description="Deploy QmsGovernanceRewards.sol to publish real QMS governance proposals and accept on-chain votes."
            />
          ) : proposals.length === 0 ? (
            <EmptyState
              icon={<Vote className="h-5 w-5" aria-hidden="true" />}
              title="No active proposals on-chain"
              description="No governance proposals have been created on this contract yet."
            />
          ) : (
            <div className="space-y-4">
              {proposals.map((p) => {
                const nowSec = Math.floor(Date.now() / 1000);
                const isOpen = nowSec >= p.startTime && nowSec <= p.endTime;
                return (
                  <div
                    key={p.id}
                    className="space-y-3 rounded-xl border border-white/[0.08] bg-[#090E1B]/75 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#F1F5FC]">
                        #{p.id} · {p.title}
                      </h3>
                      <Badge variant={isOpen ? "success" : "outline"}>
                        {isOpen ? "Voting Open" : "Closed"}
                      </Badge>
                    </div>
                    <p className="text-[#94A3B8]">{p.description}</p>
                    <div className="flex flex-wrap gap-4 font-mono text-[11px] text-[#CBD5E1]">
                      <span>For: {formatQms(p.forVotes, 2)}</span>
                      <span>Against: {formatQms(p.againstVotes, 2)}</span>
                      <span>Abstain: {formatQms(p.abstainVotes, 2)}</span>
                      <span>Snapshot #{p.snapshotBlock.toString()}</span>
                    </div>

                    {p.hasVoted ? (
                      <div className="inline-flex items-center gap-1.5 text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Already voted on this proposal</span>
                      </div>
                    ) : isOpen ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleVote(p.id, 1)}
                          disabled={isSigning || isConfirming}
                        >
                          Vote For
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleVote(p.id, 0)}
                          disabled={isSigning || isConfirming}
                        >
                          Vote Against
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleVote(p.id, 2)}
                          disabled={isSigning || isConfirming}
                        >
                          Abstain
                        </Button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Vote & Claim History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Governance &amp; Reward Claim History
          </CardTitle>
          <CardDescription>
            Verified on-chain vote and reward claim transactions for your
            wallet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {(govApi?.history ?? []).length === 0 ? (
            <p className="py-4 text-xs text-[#94A3B8]">
              No verified governance votes or reward claims recorded for this
              wallet yet.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#090E1B]/70">
              {(govApi?.history ?? []).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#F1F5FC]">
                      {item.action_type === "vote"
                        ? `Vote Cast · Proposal #${item.proposal_id ?? "—"}`
                        : `Reward Claimed · ${formatQms(item.amount_wei, 4)} QMS`}
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {formatRelativeTime(item.created_at)}
                    </p>
                  </div>
                  <a
                    href={getExplorerTxUrl(item.tx_hash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[#36C5D9] hover:underline"
                  >
                    <span>{truncateHex(item.tx_hash, 6, 4)}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
