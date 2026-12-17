import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { QMS_TESTNET } from "@/config/network";
import {
  DuplicatePaymentError,
  getGroupBillById,
  recordGroupSplitPayment,
  recordVerifiedTransaction,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyTransactionOnChain } from "@/lib/rpc";
import { isValidTxHash, normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

const payShareSchema = z.object({
  participantAddress: z.string().min(42).max(42),
  txHash: z.string().refine(isValidTxHash, "Invalid transaction hash."),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const item = await getGroupBillById(id);
  if (!item) {
    return NextResponse.json({ error: "Group bill not found." }, { status: 404 });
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
  const rate = checkRateLimit(`pay-split:${clientIp}`, 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  try {
    const bill = await getGroupBillById(id);
    if (!bill) {
      return NextResponse.json(
        { error: "Group bill not found." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = payShareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payload." },
        { status: 400 }
      );
    }

    const participantAddress = normalizeAddress(parsed.data.participantAddress);
    const participant = bill.participants.find(
      (p) => p.participant_address.toLowerCase() === participantAddress
    );
    if (!participant) {
      return NextResponse.json(
        { error: "Address is not a participant in this Group Split bill." },
        { status: 400 }
      );
    }
    if (participant.status === "paid") {
      return NextResponse.json(
        { error: "This participant has already settled their share." },
        { status: 409 }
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
        { error: "Transaction reverted on-chain." },
        { status: 400 }
      );
    }

    const allowedRecipients = [bill.recipient_address.toLowerCase()];
    if (bill.contract_address) {
      allowedRecipients.push(bill.contract_address.toLowerCase());
    }
    if (!onChain.to || !allowedRecipients.includes(onChain.to.toLowerCase())) {
      return NextResponse.json(
        {
          error:
            "Transaction target does not match bill recipient or Group Split contract.",
        },
        { status: 400 }
      );
    }

    if (onChain.valueWei < BigInt(participant.share_wei)) {
      return NextResponse.json(
        {
          error:
            "Transaction value is less than the participant's required share.",
        },
        { status: 400 }
      );
    }

    const updated = await recordGroupSplitPayment({
      billId: id,
      participantAddress,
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
      category: "group_split",
      reference_id: id,
      note: `${bill.title} (${participantAddress.slice(0, 8)})`,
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
            : "Failed to verify Group Split payment.",
      },
      { status: 400 }
    );
  }
}
