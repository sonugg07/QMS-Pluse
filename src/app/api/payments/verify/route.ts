import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { QMS_TESTNET } from "@/config/network";
import { recordVerifiedTransaction } from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyTransactionOnChain } from "@/lib/rpc";
import { isValidTxHash } from "@/lib/validation";

const verifyPaymentSchema = z.object({
  txHash: z.string().refine(isValidTxHash, "Invalid transaction hash."),
  category: z
    .enum([
      "send",
      "receive",
      "payment_request",
      "group_split",
      "private_invoice",
      "strategy_deposit",
      "strategy_withdraw",
      "governance_vote",
      "reward_claim",
    ])
    .optional(),
  referenceId: z.string().max(120).optional(),
  note: z.string().max(240).optional(),
});

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`verify-tx:${clientIp}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded while verifying transaction." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = verifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400 }
      );
    }

    const onChain = await verifyTransactionOnChain(
      parsed.data.txHash as `0x${string}`
    );

    const status =
      onChain.status === "success"
        ? "confirmed"
        : onChain.status === "reverted"
          ? "failed"
          : "pending";

    const record = await recordVerifiedTransaction({
      tx_hash: onChain.hash,
      chain_id: QMS_TESTNET.chainId,
      from_address: onChain.from,
      to_address: onChain.to,
      amount_wei: onChain.valueWei.toString(),
      status,
      block_number:
        onChain.blockNumber !== null ? Number(onChain.blockNumber) : null,
      confirmations: onChain.confirmations,
      category: parsed.data.category ?? "send",
      reference_id: parsed.data.referenceId ?? null,
      note: parsed.data.note?.trim() || null,
    });

    return NextResponse.json({
      transaction: record,
      onChain: {
        ...onChain,
        valueWei: onChain.valueWei.toString(),
        blockNumber: onChain.blockNumber?.toString() ?? null,
        finalizedBlockNumber: onChain.finalizedBlockNumber?.toString() ?? null,
        gasUsed: onChain.gasUsed?.toString() ?? null,
        effectiveGasPrice: onChain.effectiveGasPrice?.toString() ?? null,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to verify transaction on QMS Testnet.",
      },
      { status: 502 }
    );
  }
}
