"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  Coins,
  Copy,
  ExternalLink,
  Loader2,
  PlusCircle,
  Rocket,
  ShieldAlert,
  Vote,
} from "lucide-react";
import { isAddress, type Address } from "viem";
import {
  useAccount,
  usePublicClient,
  useWaitForTransactionReceipt,
  useWalletClient,
  useWriteContract,
} from "wagmi";
import { getExplorerAddressUrl, getExplorerTxUrl, QMS_TESTNET } from "@/config/network";
import {
  GOVERNANCE_CONTRACT_STORAGE_KEY,
  QMS_GOVERNANCE_CONTRACT_ADDRESS,
  QMS_GOVERNANCE_REWARDS_ABI,
  QMS_GOVERNANCE_REWARDS_BYTECODE,
} from "@/contracts/qmsGovernanceRewards";
import { formatQms, formatRelativeTime } from "@/lib/format";
import type { GovernanceActivityRecord } from "@/lib/persistence";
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
  const { data: walletClient } = useWalletClient({
    chainId: QMS_TESTNET.chainId,
  });
  const { pushToast } = useToast();

  const [savedContractAddress, setSavedContractAddress] =
    useState<Address | null>(QMS_GOVERNANCE_CONTRACT_ADDRESS);
  const [customAddressInput, setCustomAddressInput] = useState("");
  const [deploying, setDeploying] = useState(false);

  const [govApi, setGovApi] = useState<GovernanceApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [contractAdmin, setContractAdmin] = useState<string | null>(null);
  const [proposals, setProposals] = useState<OnChainProposal[]>([]);
  const [votingPowerWei, setVotingPowerWei] = useState<bigint | null>(null);
  const [rewardPoolWei, setRewardPoolWei] = useState<bigint | null>(null);
  const [claimableWei, setClaimableWei] = useState<bigint | null>(null);

  // Interactive on-chain action inputs
  const [stakeAmount, setStakeAmount] = useState("1");
  const [propTitle, setPropTitle] = useState("");
  const [propDesc, setPropDesc] = useState("");
  const [propHours, setPropHours] = useState("72");
  const [fundBudgetAmount, setFundBudgetAmount] = useState("2");
  const [allocRecipient, setAllocRecipient] = useState("");
  const [allocAmount, setAllocAmount] = useState("0.25");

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

  useEffect(() => {
    if (QMS_GOVERNANCE_CONTRACT_ADDRESS || typeof window === "undefined") return;
    const stored = window.localStorage.getItem(GOVERNANCE_CONTRACT_STORAGE_KEY);
    if (stored && isAddress(stored)) {
      setSavedContractAddress(stored as Address);
    }
  }, []);

  const activeContractAddress =
    QMS_GOVERNANCE_CONTRACT_ADDRESS ?? savedContractAddress;

  const loadGovernanceApi = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (address) params.set("address", address);
      if (activeContractAddress) {
        params.set("contractAddress", activeContractAddress);
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/governance${qs}`, { cache: "no-store" });
      if (res.ok) {
        setGovApi((await res.json()) as GovernanceApiResponse);
      }
    } finally {
      setLoading(false);
    }
  }, [address, activeContractAddress]);

  useEffect(() => {
    void loadGovernanceApi();
  }, [loadGovernanceApi]);

  const contractDeployed = Boolean(
    govApi?.contractDeployed && activeContractAddress
  );

  const loadOnChainGovernance = useCallback(async () => {
    if (!contractDeployed || !publicClient || !activeContractAddress) {
      setContractAdmin(null);
      setProposals([]);
      setVotingPowerWei(null);
      setRewardPoolWei(null);
      setClaimableWei(null);
      return;
    }

    try {
      const [adminAddr, nextId, pool] = await Promise.all([
        publicClient.readContract({
          address: activeContractAddress,
          abi: QMS_GOVERNANCE_REWARDS_ABI,
          functionName: "admin",
        }),
        publicClient.readContract({
          address: activeContractAddress,
          abi: QMS_GOVERNANCE_REWARDS_ABI,
          functionName: "nextProposalId",
        }),
        publicClient.readContract({
          address: activeContractAddress,
          abi: QMS_GOVERNANCE_REWARDS_ABI,
          functionName: "rewardPoolBalance",
        }),
      ]);

      setContractAdmin(adminAddr.toLowerCase());
      setRewardPoolWei(pool);

      if (address) {
        const [power, claimable] = await Promise.all([
          publicClient.readContract({
            address: activeContractAddress,
            abi: QMS_GOVERNANCE_REWARDS_ABI,
            functionName: "votingDepositBalance",
            args: [address],
          }),
          publicClient.readContract({
            address: activeContractAddress,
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
            address: activeContractAddress,
            abi: QMS_GOVERNANCE_REWARDS_ABI,
            functionName: "proposals",
            args: [BigInt(i)],
          }),
          address
            ? publicClient.readContract({
                address: activeContractAddress,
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
  }, [contractDeployed, publicClient, activeContractAddress, address]);

  useEffect(() => {
    void loadOnChainGovernance();
  }, [loadOnChainGovernance]);

  useEffect(() => {
    if (!txHash || !receipt || !address) return;
    let active = true;

    async function handleConfirmedTx() {
      if (pendingAction && activeContractAddress) {
        try {
          await fetch("/api/governance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              walletAddress: address,
              contractAddress: activeContractAddress,
              actionType: pendingAction.actionType,
              proposalId: pendingAction.proposalId ?? null,
              support: pendingAction.support ?? null,
              amountWei: pendingAction.amountWei ?? "0",
              txHash,
            }),
          });
        } catch {
          // Non-blocking
        }
      }

      if (active) {
        setPendingAction(null);
        setPropTitle("");
        setPropDesc("");
        pushToast({
          title: "Governance transaction confirmed",
          variant: "success",
        });
        await Promise.all([loadGovernanceApi(), loadOnChainGovernance()]);
      }
    }

    void handleConfirmedTx();
    return () => {
      active = false;
    };
  }, [
    txHash,
    receipt,
    pendingAction,
    address,
    activeContractAddress,
    loadGovernanceApi,
    loadOnChainGovernance,
    pushToast,
  ]);

  async function handleDeployGovernance() {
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

    setDeploying(true);
    try {
      const hash = await walletClient.deployContract({
        abi: QMS_GOVERNANCE_REWARDS_ABI,
        bytecode: QMS_GOVERNANCE_REWARDS_BYTECODE,
        args: [],
        account: address,
      });

      pushToast({
        title: "Deployment submitted",
        description: "Waiting for QMS Testnet block confirmation…",
        variant: "info",
      });

      const deployReceipt = await publicClient.waitForTransactionReceipt({ hash });
      if (!deployReceipt.contractAddress) {
        throw new Error("Deployment receipt did not return a contract address.");
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          GOVERNANCE_CONTRACT_STORAGE_KEY,
          deployReceipt.contractAddress
        );
      }
      setSavedContractAddress(deployReceipt.contractAddress);
      pushToast({
        title: "QmsGovernanceRewards Deployed",
        description: `Live at ${truncateHex(deployReceipt.contractAddress)} on Chain 19480.`,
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

  function handleConnectExistingContract(e: React.FormEvent) {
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
      window.localStorage.setItem(GOVERNANCE_CONTRACT_STORAGE_KEY, trimmed);
    }
    setSavedContractAddress(trimmed as Address);
    setCustomAddressInput("");
    pushToast({
      title: "Verifying governance contract",
      description: `Checking ${truncateHex(trimmed)} on QMS Testnet…`,
      variant: "info",
    });
  }

  async function handleStakeVotingPower() {
    if (!contractDeployed || !activeContractAddress) return;
    let wei: bigint;
    try {
      wei = parseQmsAmountWei(stakeAmount);
    } catch (err) {
      pushToast({
        title: "Invalid stake amount",
        description: err instanceof Error ? err.message : "Check amount.",
        variant: "error",
      });
      return;
    }
    await writeContractAsync({
      address: activeContractAddress,
      abi: QMS_GOVERNANCE_REWARDS_ABI,
      functionName: "depositVotingStake",
      value: wei,
      chainId: QMS_TESTNET.chainId,
    });
  }

  async function handleCreateProposal(e: React.FormEvent) {
    e.preventDefault();
    if (!contractDeployed || !activeContractAddress) return;
    const hours = Number(propHours);
    if (!propTitle.trim() || !propDesc.trim() || !Number.isFinite(hours) || hours < 1) {
      pushToast({
        title: "Invalid proposal details",
        description: "Enter title, description, and voting duration (>= 1 hour).",
        variant: "error",
      });
      return;
    }
    await writeContractAsync({
      address: activeContractAddress,
      abi: QMS_GOVERNANCE_REWARDS_ABI,
      functionName: "createProposal",
      args: [propTitle.trim(), propDesc.trim(), BigInt(Math.round(hours * 3600))],
      chainId: QMS_TESTNET.chainId,
    });
  }

  async function handleFundRewardBudget() {
    if (!contractDeployed || !activeContractAddress) return;
    const wei = parseQmsAmountWei(fundBudgetAmount);
    await writeContractAsync({
      address: activeContractAddress,
      abi: QMS_GOVERNANCE_REWARDS_ABI,
      functionName: "fundRewardBudget",
      value: wei,
      chainId: QMS_TESTNET.chainId,
    });
  }

  async function handleAllocateReward(e: React.FormEvent) {
    e.preventDefault();
    if (!contractDeployed || !activeContractAddress) return;
    if (!isAddress(allocRecipient.trim())) {
      pushToast({
        title: "Invalid recipient",
        description: "Enter a valid wallet address.",
        variant: "error",
      });
      return;
    }
    const wei = parseQmsAmountWei(allocAmount);
    await writeContractAsync({
      address: activeContractAddress,
      abi: QMS_GOVERNANCE_REWARDS_ABI,
      functionName: "allocateParticipationReward",
      args: [allocRecipient.trim() as Address, wei],
      chainId: QMS_TESTNET.chainId,
    });
  }

  async function handleVote(proposalId: number, support: 0 | 1 | 2) {
    if (!contractDeployed || !activeContractAddress) return;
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
      address: activeContractAddress,
      abi: QMS_GOVERNANCE_REWARDS_ABI,
      functionName: "castVote",
      args: [BigInt(proposalId), support],
      chainId: QMS_TESTNET.chainId,
    });
  }

  async function handleClaimRewards() {
    if (
      !contractDeployed ||
      !activeContractAddress ||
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
      address: activeContractAddress,
      abi: QMS_GOVERNANCE_REWARDS_ABI,
      functionName: "claimReward",
      chainId: QMS_TESTNET.chainId,
    });
  }

  const isAdmin = Boolean(
    address && contractAdmin && address.toLowerCase() === contractAdmin
  );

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

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={contractDeployed ? "success" : "warning"}
            className="w-fit font-mono text-[11px]"
          >
            {loading
              ? "Checking Contract…"
              : contractDeployed && activeContractAddress
                ? `Contract Live · ${truncateHex(activeContractAddress)}`
                : "Unavailable · Contract Not Deployed"}
          </Badge>
          {contractDeployed && activeContractAddress ? (
            <div className="flex items-center gap-1.5 text-xs">
              <a
                href={getExplorerAddressUrl(activeContractAddress)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[#36C5D9] hover:underline"
              >
                <span>Explorer</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(activeContractAddress);
                  pushToast({ title: "Contract address copied", variant: "info" });
                }}
                aria-label="Copy governance contract address"
                className="text-[#94A3B8] hover:text-white"
              >
                <Copy className="h-3 w-3" />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {!loading && !contractDeployed ? (
        <div
          role="status"
          className="space-y-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-xs text-amber-200"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div className="space-y-1">
              <p className="font-semibold text-[#F1F5FC]">
                Governance &amp; Rewards Contract Not Deployed
              </p>
              <p className="leading-relaxed text-[#CBD5E1]">
                Deploy <code>contracts/src/QmsGovernanceRewards.sol</code> on{" "}
                {QMS_TESTNET.name} (Chain {QMS_TESTNET.chainId}) directly from
                your connected wallet below, or paste an existing deployed
                contract address. No fake proposals or synthetic reward balances
                are shown.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-amber-500/20 pt-4 md:grid-cols-2">
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#090E1B]/80 p-4">
              <p className="font-semibold text-[#F1F5FC]">
                Deploy QmsGovernanceRewards with Connected Wallet
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                Your connected wallet becomes contract admin so you can publish
                real proposals and fund participation rewards on-chain.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  disabled={deploying || !isConnected}
                  onClick={() => void handleDeployGovernance()}
                >
                  {deploying ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Deploying…</span>
                    </>
                  ) : (
                    <>
                      <Rocket className="h-3.5 w-3.5" />
                      <span>Deploy Governance Contract</span>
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
                  placeholder="0x deployed QmsGovernanceRewards address…"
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

      {/* Voting Power + Participation Rewards Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase tracking-wider text-[#94A3B8]">
              Snapshot Voting Power
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="font-mono text-2xl font-bold text-[#F1F5FC]">
              {contractDeployed && votingPowerWei !== null
                ? `${formatQms(votingPowerWei, 4)} QMS`
                : "Unavailable"}
            </p>
            {contractDeployed ? (
              <div className="flex gap-2">
                <Input
                  inputMode="decimal"
                  value={stakeAmount}
                  onChange={(e) => setStakeAmount(e.target.value)}
                  placeholder="1.0 QMS"
                  className="h-8 font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isSigning || isConfirming || !isConnected}
                  onClick={() => void handleStakeVotingPower()}
                >
                  Stake
                </Button>
              </div>
            ) : (
              <p className="text-xs text-[#94A3B8]">
                Checkpoint-staked power prevents last-minute balance swings.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase tracking-wider text-[#94A3B8]">
              Funded Reward Pool Budget
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="font-mono text-2xl font-bold text-[#36C5D9]">
              {contractDeployed && rewardPoolWei !== null
                ? `${formatQms(rewardPoolWei, 4)} QMS`
                : "Unavailable"}
            </p>
            {contractDeployed ? (
              <div className="flex gap-2">
                <Input
                  inputMode="decimal"
                  value={fundBudgetAmount}
                  onChange={(e) => setFundBudgetAmount(e.target.value)}
                  placeholder="2.0 QMS"
                  className="h-8 font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isSigning || isConfirming || !isConnected}
                  onClick={() => void handleFundRewardBudget()}
                >
                  <Coins className="h-3.5 w-3.5" />
                  <span>Fund</span>
                </Button>
              </div>
            ) : (
              <p className="text-xs text-[#94A3B8]">
                Pre-funded budget only; unlimited token minting is disabled.
              </p>
            )}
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

      {/* Admin Governance Controls (only when connected wallet == contract admin) */}
      {contractDeployed && isAdmin ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <PlusCircle className="h-4 w-4 text-[#36C5D9]" />
                <span>Admin: Publish On-Chain Proposal</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateProposal} className="space-y-3 text-xs">
                <Input
                  value={propTitle}
                  onChange={(e) => setPropTitle(e.target.value)}
                  placeholder="Proposal title…"
                />
                <Input
                  value={propDesc}
                  onChange={(e) => setPropDesc(e.target.value)}
                  placeholder="Proposal description & specification…"
                />
                <div className="flex items-center gap-2">
                  <Input
                    value={propHours}
                    onChange={(e) => setPropHours(e.target.value)}
                    placeholder="72"
                    className="w-24 font-mono"
                  />
                  <span className="text-[#94A3B8]">hours voting window</span>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSigning || isConfirming}
                    className="ml-auto"
                  >
                    Create Proposal
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Award className="h-4 w-4 text-[#A78BFA]" />
                <span>Admin: Allocate Participation Reward</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAllocateReward} className="space-y-3 text-xs">
                <Input
                  value={allocRecipient}
                  onChange={(e) => setAllocRecipient(e.target.value)}
                  placeholder="0x eligible participant address…"
                  className="font-mono"
                />
                <div className="flex items-center gap-2">
                  <Input
                    inputMode="decimal"
                    value={allocAmount}
                    onChange={(e) => setAllocAmount(e.target.value)}
                    placeholder="0.25"
                    className="w-28 font-mono"
                  />
                  <span className="text-[#94A3B8]">QMS from funded pool</span>
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={isSigning || isConfirming}
                    className="ml-auto"
                  >
                    Allocate
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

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
              description="Deploy QmsGovernanceRewards.sol above to publish real QMS governance proposals and accept on-chain votes."
            />
          ) : proposals.length === 0 ? (
            <EmptyState
              icon={<Vote className="h-5 w-5" aria-hidden="true" />}
              title="No active proposals on-chain"
              description="Use the Admin panel (as contract deployer) to publish the first QMS Testnet proposal."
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

      <FeatureHelpStrip featureIds={["governance"]} />
    </div>
  );
}
