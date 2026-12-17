import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { QMS_TESTNET } from "@/config/network";
import {
  DuplicatePaymentError,
  getPaymentRequestById,
  recordPaymentRequestSettlement,
  recordVerifiedTransaction,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyTransactionOnChain } from "@/lib/rpc";
import { isValidTxHash } from "@/lib/validation";

export const dynamic = "force-dynamic";

const settleSchema = z.object({
  txHash: z.string().refine(isValidTxHash, "Invalid transaction hash."),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const item = await getPaymentRequestById(id);
  if (!item) {
    return NextResponse.json(
      { error: "Payment request not found." },
      { status: 404 }
    );
  }
  return NextResponse.json({ item });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`settle-pr:${clientIp}`, 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  try {
    const existing = await getPaymentRequestById(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Payment request not found." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = settleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid txHash." },
        { status: 400 }
      );
    }

    const onChain = await verifyTransactionOnChain(
      parsed.data.txHash as `0x${string}`
    );

    if (onChain.status === "pending" || onChain.blockNumber === null) {
      return NextResponse.json(
        { error: "Transaction is still pending confirmation on QMS Testnet." },
        { status: 409 }
      );
    }
    if (onChain.status !== "success") {
      return NextResponse.json(
        { error: "On-chain transaction reverted and cannot settle this request." },
        { status: 400 }
      );
    }
    if (
      !onChain.to ||
      onChain.to.toLowerCase() !== existing.recipient_address.toLowerCase()
    ) {
      return NextResponse.json(
        {
          error:
            "Transaction recipient does not match this payment request recipient.",
        },
        { status: 400 }
      );
    }
    if (onChain.valueWei <= 0n) {
      return NextResponse.json(
        { error: "Transaction value must be greater than 0 QMS." },
        { status: 400 }
      );
    }

    const updated = await recordPaymentRequestSettlement({
      id,
      txHash: onChain.hash,
      fromAddress: onChain.from,
      toAddress: onChain.to,
      amountWei: onChain.valueWei.toString(),
      blockNumber: Number(onChain.blockNumber),
    });

    await recordVerifiedTransaction({
      tx_hash: onChain.hash,
      chain_id: QMS_TESTNET.chainId,
      from_address: onChain.from,
      to_address: onChain.to,
      amount_wei: onChain.valueWei.toString(),
      status: "confirmed",
      block_number: Number(onChain.blockNumber),
      confirmations: onChain.confirmations,
      category: "payment_request",
      reference_id: id,
      note: existing.description || `Payment Request ${id.slice(0, 8)}`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    if (err instanceof DuplicatePaymentError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to verify payment request settlement.",
      },
      { status: 400 }
    );
  }
}
