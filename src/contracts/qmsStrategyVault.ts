import type { Address } from "viem";

export const QMS_STRATEGY_CONTRACT_ADDRESS =
  (process.env.NEXT_PUBLIC_STRATEGY_CONTRACT_ADDRESS?.trim() ||
    null) as Address | null;

export const QMS_STRATEGY_VAULT_ABI = [
  {
    type: "function",
    name: "rewardPoolBalance",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "rewardBpsPer30Days",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "previewReward",
    stateMutability: "view",
    inputs: [
      { name: "principal", type: "uint256" },
      { name: "lockDurationSeconds", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "getOwnerStrategyIds",
    stateMutability: "view",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ name: "", type: "uint256[]" }],
  },
  {
    type: "function",
    name: "strategies",
    stateMutability: "view",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "owner", type: "address" },
      { name: "principal", type: "uint256" },
      { name: "lockDuration", type: "uint256" },
      { name: "startedAt", type: "uint64" },
      { name: "unlockAt", type: "uint64" },
      { name: "allocatedReward", type: "uint256" },
      { name: "withdrawn", type: "bool" },
      { name: "termsHash", type: "string" },
    ],
  },
  {
    type: "function",
    name: "createStrategy",
    stateMutability: "payable",
    inputs: [
      { name: "lockDurationSeconds", type: "uint256" },
      { name: "termsHash", type: "string" },
      { name: "clientNonce", type: "bytes32" },
    ],
    outputs: [{ name: "strategyId", type: "uint256" }],
  },
  {
    type: "function",
    name: "withdrawStrategy",
    stateMutability: "nonpayable",
    inputs: [{ name: "strategyId", type: "uint256" }],
    outputs: [],
  },
] as const;
