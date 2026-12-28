import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { QMS_TESTNET } from "@/config/network";
import {
  createPrivateInvoice,
  DuplicatePaymentError,
  getPrivateInvoiceById,
  recordPrivateInvoiceSettlement,
  recordVerifiedTransaction,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyTransactionOnChain } from "@/lib/rpc";
import { isValidTxHash, normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

const invoiceSnapshotSchema = z.object({
  creatorAddress: z.string().min(42).max(42),
  recipientAddress: z.string().min(42).max(42),
  payerAddress: z.string().min(42).max(42).nullable().optional(),
  amountWei: z.string().regex(/^[0-9]+$/),
  encryptedPayload: z.string().min(12).max(12000),
  iv: z.string().min(8).max(128),
  salt: z.string().min(8).max(128),
  publicSummary: z.string().max(80).optional(),
});

const settleInvoiceSchema = z.object({
  txHash: z.string().refine(isValidTxHash, "Invalid transaction hash."),
  invoiceSnapshot: invoiceSnapshotSchema.optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const invoice = await getPrivateInvoiceById(id);
  if (!invoice) {
    return NextResponse.json(
      { error: "Private invoice not found." },
      { status: 404 }
    );
  }
  return NextResponse.json({ invoice });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`settle-invoice:${clientIp}`, 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many settlement requests." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = settleInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid transaction hash." },
        { status: 400 }
      );
    }

    let invoice = await getPrivateInvoiceById(id);
    const snapshot = parsed.data.invoiceSnapshot;

    if (!invoice && !snapshot) {
      return NextResponse.json(
        { error: "Private invoice not found." },
        { status: 404 }
      );
    }

    const expectedRecipient = invoice
      ? invoice.recipient_address
      : normalizeAddress(snapshot!.recipientAddress);
    const expectedPayer = invoice
      ? invoice.payer_address
      : snapshot?.payerAddress
        ? normalizeAddress(snapshot.payerAddress)
        : null;
    const expectedAmountWei = invoice
      ? BigInt(invoice.amount_wei)
      : BigInt(snapshot!.amountWei);

    const onChain = await verifyTransactionOnChain(
      parsed.data.txHash as `0x${string}`
    );

    if (onChain.status !== "success" || onChain.blockNumber === null) {
      return NextResponse.json(
        {
          error:
            onChain.status === "reverted"
              ? "Transaction reverted on-chain."
              : "Transaction is still pending confirmation.",
        },
        { status: 400 }
      );
    }

    if (!onChain.to || onChain.to.toLowerCase() !== expectedRecipient) {
      return NextResponse.json(
        { error: "Transaction recipient does not match the private invoice recipient." },
        { status: 400 }
      );
    }

    if (expectedPayer && onChain.from.toLowerCase() !== expectedPayer) {
      return NextResponse.json(
        { error: "Sender wallet does not match the designated payer on this invoice." },
        { status: 400 }
      );
    }

    if (onChain.valueWei < expectedAmountWei) {
      return NextResponse.json(
        { error: "Transferred QMS amount is less than the invoice total." },
        { status: 400 }
      );
    }

    // Re-hydrate portable encrypted invoice on cold serverless containers once payment is proven on-chain
    if (!invoice && snapshot) {
      invoice = await createPrivateInvoice({
        id,
        creatorAddress: normalizeAddress(snapshot.creatorAddress),
        payerAddress: expectedPayer,
        recipientAddress: expectedRecipient,
        amountWei: snapshot.amountWei,
        encryptedPayload: snapshot.encryptedPayload,
        iv: snapshot.iv,
        salt: snapshot.salt,
        publicSummary: snapshot.publicSummary,
      });
    }

    if (!invoice) {
      return NextResponse.json(
        { error: "Private invoice not found." },
        { status: 404 }
      );
    }

    const updated = await recordPrivateInvoiceSettlement({
      id: invoice.id,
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
      category: "private_invoice",
      reference_id: invoice.id,
      note: "Private Invoice Settlement",
    });

    return NextResponse.json({
      invoice: updated,
      finalityStatus: onChain.finalityStatus,
      finalizedBlockNumber: onChain.finalizedBlockNumber?.toString() ?? null,
    });
  } catch (err) {
    if (err instanceof DuplicatePaymentError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to verify private invoice payment.",
      },
      { status: 500 }
    );
  }
}
