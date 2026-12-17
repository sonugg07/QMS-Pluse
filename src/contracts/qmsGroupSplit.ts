import type { Address } from "viem";

export function getGroupSplitContractAddress(): Address | null {
  const raw = process.env.NEXT_PUBLIC_GROUP_SPLIT_CONTRACT_ADDRESS?.trim();
  if (!raw || !/^0x[a-fA-F0-9]{40}$/.test(raw)) {
    return null;
  }
  return raw as Address;
}

export const QMS_GROUP_SPLIT_ABI = [
  {
    type: "function",
    name: "createBill",
    stateMutability: "nonpayable",
    inputs: [
      { name: "recipient", type: "address" },
      { name: "participants", type: "address[]" },
      { name: "shares", type: "uint256[]" },
      { name: "title", type: "string" },
      { name: "externalRef", type: "bytes32" },
    ],
    outputs: [{ name: "billId", type: "uint256" }],
  },
  {
    type: "function",
    name: "payShare",
    stateMutability: "payable",
    inputs: [
      { name: "billId", type: "uint256" },
      { name: "paymentRef", type: "bytes32" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "cancelBill",
    stateMutability: "nonpayable",
    inputs: [{ name: "billId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "getBill",
    stateMutability: "view",
    inputs: [{ name: "billId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "creator", type: "address" },
          { name: "recipient", type: "address" },
          { name: "totalAmount", type: "uint256" },
          { name: "collectedAmount", type: "uint256" },
          { name: "participantCount", type: "uint256" },
          { name: "paidCount", type: "uint256" },
          { name: "createdAt", type: "uint256" },
          { name: "externalRef", type: "bytes32" },
          { name: "title", type: "string" },
          { name: "cancelled", type: "bool" },
          { name: "settled", type: "bool" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "getParticipant",
    stateMutability: "view",
    inputs: [
      { name: "billId", type: "uint256" },
      { name: "participant", type: "address" },
    ],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "share", type: "uint256" },
          { name: "paidAmount", type: "uint256" },
          { name: "paidAt", type: "uint256" },
          { name: "paymentRef", type: "bytes32" },
          { name: "paid", type: "bool" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "remainingBalance",
    stateMutability: "view",
    inputs: [{ name: "billId", type: "uint256" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "event",
    name: "BillCreated",
    inputs: [
      { name: "billId", type: "uint256", indexed: true },
      { name: "creator", type: "address", indexed: true },
      { name: "recipient", type: "address", indexed: true },
      { name: "totalAmount", type: "uint256", indexed: false },
      { name: "participantCount", type: "uint256", indexed: false },
      { name: "externalRef", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "SharePaid",
    inputs: [
      { name: "billId", type: "uint256", indexed: true },
      { name: "participant", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "paymentRef", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "BillSettled",
    inputs: [
      { name: "billId", type: "uint256", indexed: true },
      { name: "recipient", type: "address", indexed: true },
      { name: "totalAmount", type: "uint256", indexed: false },
    ],
  },
] as const;
