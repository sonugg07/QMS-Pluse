import { hexToString, type Address, type PublicClient } from "viem";
import {
  QMS_MEMO_ESCROW_BYTECODE,
  QMS_MEMO_ESCROW_COMPILED_ABI,
} from "./compiledArtifacts";

export const MEMO_ESCROW_CONTRACT_STORAGE_KEY =
  "qms_pulse_memo_escrow_contract";

export const QMS_MEMO_ESCROW_CONTRACT_ADDRESS =
  (process.env.NEXT_PUBLIC_MEMO_ESCROW_CONTRACT_ADDRESS?.trim() ||
    null) as Address | null;

export const QMS_MEMO_ESCROW_ABI = QMS_MEMO_ESCROW_COMPILED_ABI;
export { QMS_MEMO_ESCROW_BYTECODE };

/**
 * Legacy v1 ABI subset for reading older QmsMemoEscrow deployments that lack
 * `protocolVersion`, `getEncryptedEnvelope`, and `redeemAccessCode`.
 */
export const QMS_MEMO_ESCROW_V1_READ_ABI = [
  {
    type: "function",
    name: "getMemo",
    stateMutability: "view",
    inputs: [{ name: "memoId", type: "bytes32" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "sender", type: "address" },
          { name: "recipient", type: "address" },
          { name: "token", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "createdAt", type: "uint64" },
          { name: "expiresAt", type: "uint64" },
          { name: "claimedAt", type: "uint64" },
          { name: "ciphertextHash", type: "bytes32" },
          { name: "accessCodeCommitment", type: "bytes32" },
          { name: "hasPayment", type: "bool" },
          { name: "paymentStatus", type: "uint8" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "getEffectiveStatus",
    stateMutability: "view",
    inputs: [{ name: "memoId", type: "bytes32" }],
    outputs: [{ name: "", type: "uint8" }],
  },
  {
    type: "function",
    name: "getSenderMemoIds",
    stateMutability: "view",
    inputs: [{ name: "sender", type: "address" }],
    outputs: [{ name: "", type: "bytes32[]" }],
  },
  {
    type: "function",
    name: "getRecipientMemoIds",
    stateMutability: "view",
    inputs: [{ name: "recipient", type: "address" }],
    outputs: [{ name: "", type: "bytes32[]" }],
  },
  {
    type: "function",
    name: "getMemoIdsSlice",
    stateMutability: "view",
    inputs: [
      { name: "offset", type: "uint256" },
      { name: "limit", type: "uint256" },
    ],
    outputs: [{ name: "slice", type: "bytes32[]" }],
  },
] as const;

export interface EscrowEnvelopePayload {
  c: string;
  i: string;
  s: string;
  k: string;
}

export interface NormalizedChainMemo {
  sender: Address;
  recipient: Address;
  token: Address;
  amount: bigint;
  createdAt: bigint;
  expiresAt: bigint;
  claimedAt: bigint;
  ciphertextHash: `0x${string}`;
  accessCodeCommitment: `0x${string}`;
  hasPayment: boolean;
  paymentStatus: number;
  codeRedeemed: boolean;
  redeemedAt: bigint;
  protocolVersion: 1 | 2;
  encryptedEnvelope: EscrowEnvelopePayload | null;
}

interface ContractReaderClient {
  readContract: PublicClient["readContract"];
}

/**
 * Detects whether a deployed QmsMemoEscrow instance is v2 (supports on-chain encrypted
 * envelopes and `redeemAccessCode`) or legacy v1.
 */
export async function detectEscrowProtocolVersion(
  client: ContractReaderClient,
  contractAddress: Address
): Promise<1 | 2> {
  try {
    const version = await client.readContract({
      address: contractAddress,
      abi: QMS_MEMO_ESCROW_ABI,
      functionName: "protocolVersion",
    });
    return Number(version) >= 2 ? 2 : 1;
  } catch {
    return 1;
  }
}

/** Decodes hex-encoded UTF-8 envelope JSON stored privately inside QmsMemoEscrow v2. */
export function decodeEncryptedEnvelopeHex(
  envelopeHex: `0x${string}` | string | undefined | null
): EscrowEnvelopePayload | null {
  if (!envelopeHex || envelopeHex === "0x" || !envelopeHex.startsWith("0x")) {
    return null;
  }
  try {
    const rawJson = hexToString(envelopeHex as `0x${string}`);
    const parsed = JSON.parse(rawJson) as Partial<EscrowEnvelopePayload>;
    if (
      typeof parsed.c === "string" &&
      parsed.c.length > 0 &&
      typeof parsed.i === "string" &&
      typeof parsed.s === "string"
    ) {
      return {
        c: parsed.c,
        i: parsed.i,
        s: parsed.s,
        k: typeof parsed.k === "string" && parsed.k ? parsed.k : "AES-GCM-256",
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Reads `getMemo` + optional v2 `_encryptedEnvelopes` cleanly across v2 and legacy v1 contracts.
 */
export async function readEscrowMemoCompat(
  client: ContractReaderClient,
  contractAddress: Address,
  memoIdHex: `0x${string}`,
  version: 1 | 2,
  includeEnvelope = false
): Promise<NormalizedChainMemo> {
  if (version >= 2) {
    const [m, envelopeHex] = await Promise.all([
      client.readContract({
        address: contractAddress,
        abi: QMS_MEMO_ESCROW_ABI,
        functionName: "getMemo",
        args: [memoIdHex],
      }),
      includeEnvelope
        ? client
            .readContract({
              address: contractAddress,
              abi: QMS_MEMO_ESCROW_ABI,
              functionName: "getEncryptedEnvelope",
              args: [memoIdHex],
            })
            .catch(() => "0x" as `0x${string}`)
        : Promise.resolve("0x" as `0x${string}`),
    ]);

    return {
      sender: m.sender,
      recipient: m.recipient,
      token: m.token,
      amount: BigInt(m.amount),
      createdAt: BigInt(m.createdAt),
      expiresAt: BigInt(m.expiresAt),
      claimedAt: BigInt(m.claimedAt),
      ciphertextHash: m.ciphertextHash,
      accessCodeCommitment: m.accessCodeCommitment,
      hasPayment: Boolean(m.hasPayment),
      paymentStatus: Number(m.paymentStatus),
      codeRedeemed: Boolean(m.codeRedeemed),
      redeemedAt: BigInt(m.redeemedAt ?? 0),
      protocolVersion: 2,
      encryptedEnvelope: includeEnvelope
        ? decodeEncryptedEnvelopeHex(envelopeHex as `0x${string}`)
        : null,
    };
  }

  const m = await client.readContract({
    address: contractAddress,
    abi: QMS_MEMO_ESCROW_V1_READ_ABI,
    functionName: "getMemo",
    args: [memoIdHex],
  });

  return {
    sender: m.sender,
    recipient: m.recipient,
    token: m.token,
    amount: BigInt(m.amount),
    createdAt: BigInt(m.createdAt),
    expiresAt: BigInt(m.expiresAt),
    claimedAt: BigInt(m.claimedAt),
    ciphertextHash: m.ciphertextHash,
    accessCodeCommitment: m.accessCodeCommitment,
    hasPayment: Boolean(m.hasPayment),
    paymentStatus: Number(m.paymentStatus),
    codeRedeemed: false,
    redeemedAt: 0n,
    protocolVersion: 1,
    encryptedEnvelope: null,
  };
}
