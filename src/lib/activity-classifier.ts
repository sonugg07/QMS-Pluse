import { toFunctionSelector, type Abi, type AbiFunction } from "viem";
import { QMS_GOVERNANCE_REWARDS_ABI } from "@/contracts/qmsGovernanceRewards";
import { QMS_MEMO_ESCROW_ABI } from "@/contracts/qmsMemoEscrow";
import { QMS_STRATEGY_VAULT_ABI } from "@/contracts/qmsStrategyVault";
import type { ExplorerTxItem } from "@/lib/explorer";

export type ActivityCategory =
  | "payments"
  | "invoices"
  | "strategy"
  | "governance"
  | "network";

const METHOD_TITLE_MAP: Record<
  string,
  { category: ActivityCategory; title: string }
> = {
  castvote: { category: "governance", title: "Governance Vote Cast" },
  claimreward: { category: "governance", title: "Participation Reward Claimed" },
  depositvotingstake: { category: "governance", title: "Voting Stake Deposited" },
  withdrawvotingstake: { category: "governance", title: "Voting Stake Withdrawn" },
  createproposal: { category: "governance", title: "Governance Proposal Created" },
  fundrewardbudget: { category: "governance", title: "Governance Reward Pool Funded" },
  allocateparticipationreward: {
    category: "governance",
    title: "Participation Reward Allocated",
  },
  createstrategy: { category: "strategy", title: "Strategy Lock Created" },
  withdraw: { category: "strategy", title: "Strategy Lock Withdrawn" },
  fundrewardpool: { category: "strategy", title: "Strategy Reward Pool Funded" },
  creatememo: { category: "payments", title: "Encrypted Memo & Escrow Created" },
  redeemaccesscode: { category: "payments", title: "Encrypted Memo Code Redeemed" },
  claimpayment: { category: "payments", title: "Escrow Payment Claimed" },
  refundexpiredpayment: { category: "payments", title: "Expired Escrow Refunded" },
  approve: { category: "payments", title: "ERC-20 Token Approval" },
  transfer: { category: "payments", title: "Token Transfer" },
};

function buildSelectorLookup(
  abi: Abi,
  category: ActivityCategory
): Map<string, { category: ActivityCategory; fnName: string; title: string }> {
  const map = new Map<
    string,
    { category: ActivityCategory; fnName: string; title: string }
  >();
  for (const item of abi) {
    if (item.type !== "function") continue;
    const fn = item as AbiFunction;
    const selector = toFunctionSelector(fn).toLowerCase();
    const mapped = METHOD_TITLE_MAP[fn.name.toLowerCase()];
    map.set(selector, {
      category: mapped?.category ?? category,
      fnName: fn.name,
      title: mapped?.title ?? `Contract Call (${fn.name})`,
    });
  }
  return map;
}

const SELECTOR_LOOKUP = new Map<
  string,
  { category: ActivityCategory; fnName: string; title: string }
>([
  ...buildSelectorLookup(QMS_GOVERNANCE_REWARDS_ABI as Abi, "governance"),
  ...buildSelectorLookup(QMS_STRATEGY_VAULT_ABI as Abi, "strategy"),
  ...buildSelectorLookup(QMS_MEMO_ESCROW_ABI as Abi, "payments"),
]);

/**
 * Classifies an explorer transaction into its QMS Pulse workspace category
 * using exact ABI 4-byte selectors first, then method names and known contract addresses.
 */
export function classifyExplorerTransaction(
  tx: ExplorerTxItem,
  knownContracts?: {
    governance?: string | null;
    strategy?: string | null;
    memo?: string | null;
  }
): { category: ActivityCategory; title: string } {
  const selector = tx.methodSelector?.toLowerCase() ?? "";
  const methodRaw = tx.method?.trim() ?? "";
  const methodLower = methodRaw.toLowerCase();
  const toLower = tx.to?.toLowerCase() ?? "";

  if (selector && SELECTOR_LOOKUP.has(selector)) {
    const match = SELECTOR_LOOKUP.get(selector)!;
    return { category: match.category, title: match.title };
  }

  if (methodLower.startsWith("0x") && SELECTOR_LOOKUP.has(methodLower)) {
    const match = SELECTOR_LOOKUP.get(methodLower)!;
    return { category: match.category, title: match.title };
  }

  if (methodLower && METHOD_TITLE_MAP[methodLower]) {
    return METHOD_TITLE_MAP[methodLower]!;
  }

  if (knownContracts?.governance && toLower === knownContracts.governance.toLowerCase()) {
    return {
      category: "governance",
      title: methodRaw ? `Governance (${methodRaw})` : "Governance & Rewards Action",
    };
  }
  if (knownContracts?.strategy && toLower === knownContracts.strategy.toLowerCase()) {
    return {
      category: "strategy",
      title: methodRaw ? `Strategy (${methodRaw})` : "Strategy Vault Action",
    };
  }
  if (knownContracts?.memo && toLower === knownContracts.memo.toLowerCase()) {
    return {
      category: "payments",
      title: methodRaw ? `Memo Escrow (${methodRaw})` : "Encrypted Memo & Escrow",
    };
  }

  return {
    category: "payments",
    title: methodRaw ? `Wallet Tx (${methodRaw})` : "On-Chain Wallet Transfer",
  };
}
