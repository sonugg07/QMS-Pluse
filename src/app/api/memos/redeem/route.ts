import { NextRequest, NextResponse } from "next/server";
import { verifyMessage } from "viem";
import { z } from "zod";
import { getAuthenticatedWallet } from "@/lib/auth";
import {
  getEncryptedMemoByIdOrMemoId,
  redeemEncryptedMemoCode,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

const redeemSchema = z.object({
  memoId: z.string().min(6).max(100),
  recipientAddress: z.string().min(42).max(42),
  redeemCommitment: z
    .string()
    .regex(/^0x[a-fA-F0-9]{64}$/, "Invalid access code commitment."),
  signature: z
    .string()
    .regex(/^0x[a-fA-F0-9]+$/, "Invalid wallet signature.")
    .optional(),
  signedTimestamp: z.number().int().optional(),
});

function buildMemoRedemptionMessage(input: {
  memoId: string;
  recipientAddress: string;
  redeemCommitment: string;
  timestamp: number;
}): string {
  return [
    "QMS Pulse One-Time Memo Redemption",
    `Memo ID: ${input.memoId}`,
    `Recipient: ${input.recipientAddress.toLowerCase()}`,
    `Commitment: ${input.redeemCommitment.toLowerCase()}`,
    `Timestamp: ${input.timestamp}`,
  ].join("\n");
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`memo-redeem:${clientIp}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many access code attempts. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = redeemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Invalid memo redemption payload.",
        },
        { status: 400 }
      );
    }

    const recipientAddress = normalizeAddress(parsed.data.recipientAddress);
    const sessionWallet = await getAuthenticatedWallet();

    let authorizedCaller = false;
    if (sessionWallet && sessionWallet === recipientAddress) {
      authorizedCaller = true;
    } else if (parsed.data.signature && parsed.data.signedTimestamp) {
      const ageMs = Math.abs(Date.now() - parsed.data.signedTimestamp);
      if (ageMs <= 5 * 60_000) {
        const msg = buildMemoRedemptionMessage({
          memoId: parsed.data.memoId,
          recipientAddress,
          redeemCommitment: parsed.data.redeemCommitment,
          timestamp: parsed.data.signedTimestamp,
        });
        authorizedCaller = await verifyMessage({
          address: recipientAddress,
          message: msg,
          signature: parsed.data.signature as `0x${string}`,
        });
      }
    }

    if (!authorizedCaller) {
      return NextResponse.json(
        {
          error:
            "Wallet authorization required. Sign with the recipient wallet to verify ownership before redeeming.",
        },
        { status: 401 }
      );
    }

    // Legacy memos created prior to one-time access codes don't have access_code_hash
    const target = await getEncryptedMemoByIdOrMemoId(parsed.data.memoId);
    if (!target) {
      return NextResponse.json(
        { error: "Encrypted memo not found." },
        { status: 404 }
      );
    }

    if (!target.access_code_hash) {
      if (
        target.recipient_address !== recipientAddress &&
        target.sender_address !== recipientAddress
      ) {
        return NextResponse.json(
          { error: "Unauthorized wallet for this legacy memo." },
          { status: 403 }
        );
      }
      return NextResponse.json({
        redeemed: true,
        legacy: true,
        memo: target,
      });
    }

    const result = await redeemEncryptedMemoCode({
      idOrMemoId: parsed.data.memoId,
      recipientAddress,
      redeemCommitment: parsed.data.redeemCommitment,
    });

    switch (result.status) {
      case "not_found":
        return NextResponse.json(
          { error: "Encrypted memo not found." },
          { status: 404 }
        );
      case "unauthorized":
        return NextResponse.json(
          {
            error:
              "Only the authorized recipient wallet can redeem this memo.",
          },
          { status: 403 }
        );
      case "already_used":
        return NextResponse.json(
          {
            error: "This access code has already been used.",
            codeStatus: "used",
          },
          { status: 409 }
        );
      case "expired":
        return NextResponse.json(
          {
            error: "This access code has expired.",
            codeStatus: "expired",
          },
          { status: 410 }
        );
      case "invalid_code":
        return NextResponse.json(
          {
            error: "Invalid access code. Verify the secret code and try again.",
            codeStatus: "unused",
          },
          { status: 400 }
        );
      case "redeemed":
        return NextResponse.json({
          redeemed: true,
          memo: result.memo,
        });
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to verify one-time access code.",
      },
      { status: 500 }
    );
  }
}
