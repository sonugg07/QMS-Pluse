import { NextRequest, NextResponse } from "next/server";
import { isAddress, zeroAddress, type Address } from "viem";
import { z } from "zod";
import { ERC20_MINIMAL_ABI, findCanonicalToken } from "@/config/tokens";
import {
  detectEscrowProtocolVersion,
  QMS_MEMO_ESCROW_ABI,
  QMS_MEMO_ESCROW_CONTRACT_ADDRESS,
  readEscrowMemoCompat,
} from "@/contracts/qmsMemoEscrow";
import { QMS_TESTNET } from "@/config/network";
import { getAuthenticatedWallet } from "@/lib/auth";
import {
  createEncryptedMemo,
  DuplicatePaymentError,
  getActivePersistenceBackend,
  getSharedMemoEscrowContractAddress,
  listEncryptedMemosForAddress,
  recordVerifiedTransaction,
  sanitizeEncryptedMemo,
  setSharedMemoEscrowContractAddress,
  type MemoPaymentStatus,
  type PublicEncryptedMemoRecord,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { executeWithRpcFailover, verifyTransactionOnChain } from "@/lib/rpc";
import { isValidTxHash, normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

const createMemoSchema = z.object({
  memoId: z
    .string()
    .regex(/^0x[a-fA-F0-9]{64}$/, "Invalid bytes32 memo ID.")
    .optional(),
  contractAddress: z.string().min(42).max(42).optional(),
  senderAddress: z.string().min(42).max(42),
  recipientAddress: z.string().min(42).max(42),
  txHash: z.string().refine(isValidTxHash, "Invalid transaction hash.").optional(),
  ciphertext: z.string().min(12).max(16_000),
  iv: z.string().min(8).max(128),
  salt: z.string().min(8).max(128),
  keyId: z.string().min(4).max(64),
  expiresAt: z.string().datetime().nullable().optional(),
  accessCodeCommitment: z
    .string()
    .regex(/^0x[a-fA-F0-9]{64}$/, "Invalid access code commitment.")
    .optional(),
  hasPayment: z.boolean().optional(),
  paymentToken: z.string().min(42).max(42).nullable().optional(),
  paymentSymbol: z.string().min(1).max(32).nullable().optional(),
  paymentName: z.string().min(1).max(64).nullable().optional(),
  paymentDecimals: z.number().int().min(0).max(36).nullable().optional(),
  paymentAmountWei: z
    .string()
    .regex(/^[0-9]+$/, "Payment amount must be base-unit integer.")
    .nullable()
    .optional(),
});

export async function GET(request: NextRequest) {
  const rawAddress = request.nextUrl.searchParams.get("address");
  const customContract = request.nextUrl.searchParams
    .get("contractAddress")
    ?.trim();
  const sessionWallet = await getAuthenticatedWallet();

  let targetAddress = sessionWallet;
  if (rawAddress) {
    try {
      targetAddress = normalizeAddress(rawAddress);
    } catch {
      return NextResponse.json(
        { error: "Invalid wallet address." },
        { status: 400 }
      );
    }
  }

  let resolvedContract: Address | null = QMS_MEMO_ESCROW_CONTRACT_ADDRESS;
  if (customContract && isAddress(customContract)) {
    resolvedContract = customContract as Address;
  } else if (!resolvedContract) {
    const shared = await getSharedMemoEscrowContractAddress();
    if (shared && isAddress(shared)) {
      resolvedContract = shared as Address;
    }
  }

  if (!targetAddress) {
    return NextResponse.json({
      memos: [],
      contractAddress: resolvedContract,
      escrowProtocolVersion: null,
      backend: getActivePersistenceBackend(),
    });
  }

  const persisted = await listEncryptedMemosForAddress(targetAddress);
  const publicMemos: PublicEncryptedMemoRecord[] = persisted.map(
    sanitizeEncryptedMemo
  );
  let escrowProtocolVersion: 1 | 2 | null = null;

  // Merge live on-chain QmsMemoEscrow memos/payments so recipient always sees attached escrow payments cross-browser
  if (resolvedContract) {
    try {
      await executeWithRpcFailover(async (client) => {
        const code = await client.getCode({ address: resolvedContract! });
        if (!code || code === "0x") return;

        escrowProtocolVersion = await detectEscrowProtocolVersion(
          client,
          resolvedContract!
        );

        const [senderIds, recipientIds] = await Promise.all([
          client.readContract({
            address: resolvedContract!,
            abi: QMS_MEMO_ESCROW_ABI,
            functionName: "getSenderMemoIds",
            args: [targetAddress as Address],
          }),
          client.readContract({
            address: resolvedContract!,
            abi: QMS_MEMO_ESCROW_ABI,
            functionName: "getRecipientMemoIds",
            args: [targetAddress as Address],
          }),
        ]);

        const uniqueIds = Array.from(
          new Set([...senderIds, ...recipientIds].map((id) => id.toLowerCase()))
        ).slice(0, 40);

        const existingByMemoId = new Map(
          publicMemos
            .filter((m) => m.memo_id)
            .map((m) => [m.memo_id!.toLowerCase(), m])
        );

        await Promise.all(
          uniqueIds.map(async (memoIdHex) => {
            try {
              const [m, effStatus] = await Promise.all([
                readEscrowMemoCompat(
                  client,
                  resolvedContract!,
                  memoIdHex as `0x${string}`,
                  escrowProtocolVersion ?? 1,
                  true
                ),
                client.readContract({
                  address: resolvedContract!,
                  abi: QMS_MEMO_ESCROW_ABI,
                  functionName: "getEffectiveStatus",
                  args: [memoIdHex as `0x${string}`],
                }),
              ]);

              const effNum = Number(effStatus);
              const mappedPayStatus: MemoPaymentStatus =
                !m.hasPayment || effNum === 0
                  ? "none"
                  : effNum === 2
                    ? "claimed"
                    : effNum === 3
                      ? "expired"
                      : effNum === 4
                        ? "refunded"
                        : "locked";

              const existing = existingByMemoId.get(memoIdHex);
              if (existing) {
                if (existing.has_payment) {
                  existing.payment_status = mappedPayStatus;
                }
                if (m.codeRedeemed) {
                  existing.code_status = "used";
                  if (m.redeemedAt > 0n) {
                    existing.redeemed_at = new Date(
                      Number(m.redeemedAt) * 1000
                    ).toISOString();
                  }
                }
                if (!existing.ciphertext && m.encryptedEnvelope) {
                  existing.ciphertext = m.encryptedEnvelope.c;
                  existing.iv = m.encryptedEnvelope.i;
                  existing.salt = m.encryptedEnvelope.s;
                  existing.key_id = m.encryptedEnvelope.k;
                  existing.is_onchain_only = false;
                }
                return;
              }

              const tokenLower = m.token.toLowerCase();
              let symbol = "QMS";
              let name = "QMS Native";
              let decimals = 18;
              const canonical = findCanonicalToken(tokenLower);
              if (canonical) {
                symbol = canonical.symbol;
                name = canonical.name;
                decimals = canonical.decimals;
              } else if (tokenLower !== zeroAddress) {
                try {
                  const [s, n, d] = await Promise.all([
                    client.readContract({
                      address: m.token,
                      abi: ERC20_MINIMAL_ABI,
                      functionName: "symbol",
                    }),
                    client.readContract({
                      address: m.token,
                      abi: ERC20_MINIMAL_ABI,
                      functionName: "name",
                    }),
                    client.readContract({
                      address: m.token,
                      abi: ERC20_MINIMAL_ABI,
                      functionName: "decimals",
                    }),
                  ]);
                  symbol = String(s || "ERC20");
                  name = String(n || "Verified ERC-20");
                  decimals = Number(d);
                } catch {
                  symbol = "ERC20";
                  name = "Token Contract";
                }
              }

              const expIso =
                m.expiresAt > 0n
                  ? new Date(Number(m.expiresAt) * 1000).toISOString()
                  : null;
              const isExpiredNow =
                Boolean(expIso) && Date.parse(expIso!) <= Date.now();

              publicMemos.push({
                id: `onchain-${memoIdHex}`,
                memo_id: memoIdHex,
                contract_address: resolvedContract!.toLowerCase(),
                sender_address: m.sender.toLowerCase(),
                recipient_address: m.recipient.toLowerCase(),
                tx_hash: null,
                algorithm: "AES-GCM-256",
                ciphertext: m.encryptedEnvelope?.c ?? "",
                iv: m.encryptedEnvelope?.i ?? "",
                salt: m.encryptedEnvelope?.s ?? "",
                key_id: m.encryptedEnvelope?.k ?? "",
                expires_at: expIso,
                code_status: m.codeRedeemed
                  ? "used"
                  : isExpiredNow
                    ? "expired"
                    : "unused",
                redeemed_at:
                  m.redeemedAt > 0n
                    ? new Date(Number(m.redeemedAt) * 1000).toISOString()
                    : null,
                redeemed_by: m.codeRedeemed ? m.recipient.toLowerCase() : null,
                has_payment: m.hasPayment,
                payment_token: tokenLower,
                payment_symbol: symbol,
                payment_name: name,
                payment_decimals: decimals,
                payment_amount_wei: m.amount.toString(),
                payment_status: mappedPayStatus,
                claim_tx_hash: null,
                refund_tx_hash: null,
                payment_settled_at:
                  m.claimedAt > 0n
                    ? new Date(Number(m.claimedAt) * 1000).toISOString()
                    : null,
                is_onchain_only: !m.encryptedEnvelope,
                created_at: new Date(Number(m.createdAt) * 1000).toISOString(),
              });
            } catch {
              // Ignore individual lookup failure
            }
          })
        );
      });
    } catch {
      // Keep persisted memos if RPC lookup temporarily unavailable
    }
  }

  publicMemos.sort((a, b) => b.created_at.localeCompare(a.created_at));

  return NextResponse.json({
    memos: publicMemos,
    contractAddress: resolvedContract,
    escrowProtocolVersion,
    backend: getActivePersistenceBackend(),
  });
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`memos:${clientIp}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many encrypted memo requests." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = createMemoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid encrypted memo payload.",
        },
        { status: 400 }
      );
    }

    const senderAddress = normalizeAddress(parsed.data.senderAddress);
    const recipientAddress = normalizeAddress(parsed.data.recipientAddress);

    if (recipientAddress === zeroAddress) {
      return NextResponse.json(
        { error: "Recipient cannot be the zero address." },
        { status: 400 }
      );
    }
    if (recipientAddress === senderAddress) {
      return NextResponse.json(
        {
          error:
            "Recipient wallet address must differ from your sender wallet.",
        },
        { status: 400 }
      );
    }

    if (parsed.data.expiresAt) {
      const expMs = Date.parse(parsed.data.expiresAt);
      if (!Number.isFinite(expMs) || expMs <= Date.now()) {
        return NextResponse.json(
          { error: "Memo expiry date must be in the future." },
          { status: 400 }
        );
      }
    }

    const sessionWallet = await getAuthenticatedWallet();
    if (sessionWallet && sessionWallet !== senderAddress) {
      return NextResponse.json(
        { error: "Authenticated wallet does not match sender address." },
        { status: 403 }
      );
    }

    const contractAddress = parsed.data.contractAddress
      ? normalizeAddress(parsed.data.contractAddress)
      : null;

    if (parsed.data.hasPayment && !parsed.data.txHash) {
      return NextResponse.json(
        {
          error:
            "Payment attachment requires a confirmed QmsMemoEscrow transaction hash.",
        },
        { status: 400 }
      );
    }

    let confirmedBlockNumber: number | null = null;
    if (parsed.data.txHash) {
      const onChain = await verifyTransactionOnChain(
        parsed.data.txHash as `0x${string}`
      );
      if (onChain.status === "reverted") {
        return NextResponse.json(
          { error: "Linked transaction reverted on-chain." },
          { status: 400 }
        );
      }
      if (onChain.status === "pending") {
        return NextResponse.json(
          { error: "Transaction is still pending confirmation on QMS Testnet." },
          { status: 409 }
        );
      }
      if (onChain.from.toLowerCase() !== senderAddress) {
        return NextResponse.json(
          { error: "Linked transaction sender does not match memo sender." },
          { status: 400 }
        );
      }
      confirmedBlockNumber =
        onChain.blockNumber !== null ? Number(onChain.blockNumber) : null;

      // Cross-check on-chain QmsMemoEscrow state when contractAddress + memoId are supplied
      if (contractAddress && parsed.data.memoId) {
        const memoIdHex = parsed.data.memoId.toLowerCase() as `0x${string}`;
        const { data: chainMemo } = await executeWithRpcFailover(
          async (client) => {
            const ver = await detectEscrowProtocolVersion(
              client,
              contractAddress as Address
            );
            return readEscrowMemoCompat(
              client,
              contractAddress as Address,
              memoIdHex,
              ver,
              false
            );
          }
        );
        if (
          chainMemo.sender.toLowerCase() !== senderAddress ||
          chainMemo.recipient.toLowerCase() !== recipientAddress
        ) {
          return NextResponse.json(
            {
              error:
                "On-chain QmsMemoEscrow memo record does not match sender or recipient.",
            },
            { status: 400 }
          );
        }
        if (
          parsed.data.hasPayment &&
          (!chainMemo.hasPayment ||
            chainMemo.amount.toString() !== parsed.data.paymentAmountWei)
        ) {
          return NextResponse.json(
            {
              error:
                "On-chain escrow payment amount does not match submitted payment details.",
            },
            { status: 400 }
          );
        }
      }
    }

    if (contractAddress) {
      await setSharedMemoEscrowContractAddress(contractAddress);
    }

    const memo = await createEncryptedMemo({
      memoId: parsed.data.memoId ?? null,
      contractAddress,
      senderAddress,
      recipientAddress,
      txHash: parsed.data.txHash ?? null,
      ciphertext: parsed.data.ciphertext,
      iv: parsed.data.iv,
      salt: parsed.data.salt,
      keyId: parsed.data.keyId,
      expiresAt: parsed.data.expiresAt ?? null,
      accessCodeCommitment: parsed.data.accessCodeCommitment ?? null,
      hasPayment: Boolean(parsed.data.hasPayment),
      paymentToken: parsed.data.paymentToken ?? null,
      paymentSymbol: parsed.data.paymentSymbol ?? null,
      paymentName: parsed.data.paymentName ?? null,
      paymentDecimals: parsed.data.paymentDecimals ?? null,
      paymentAmountWei: parsed.data.paymentAmountWei ?? null,
    });

    if (parsed.data.txHash) {
      await recordVerifiedTransaction({
        tx_hash: parsed.data.txHash,
        chain_id: QMS_TESTNET.chainId,
        from_address: senderAddress,
        to_address: contractAddress ?? recipientAddress,
        amount_wei:
          parsed.data.hasPayment &&
          parsed.data.paymentToken?.toLowerCase() === zeroAddress
            ? (parsed.data.paymentAmountWei ?? "0")
            : "0",
        status: "confirmed",
        block_number: confirmedBlockNumber,
        confirmations: 1,
        category: "memo_create",
        reference_id: memo.memo_id ?? memo.id,
        note: parsed.data.hasPayment
          ? `Encrypted Memo + ${parsed.data.paymentSymbol ?? "Token"} Escrow`
          : "On-chain Encrypted Memo",
      });
    }

    return NextResponse.json(
      {
        memo: sanitizeEncryptedMemo(memo),
        backend: getActivePersistenceBackend(),
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof DuplicatePaymentError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to store encrypted memo.",
      },
      { status: 500 }
    );
  }
}
