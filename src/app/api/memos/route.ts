import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedWallet } from "@/lib/auth";
import {
  createEncryptedMemo,
  getActivePersistenceBackend,
  listEncryptedMemosForAddress,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyTransactionOnChain } from "@/lib/rpc";
import { isValidTxHash, normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

const createMemoSchema = z.object({
  senderAddress: z.string().min(42).max(42),
  recipientAddress: z.string().min(42).max(42),
  txHash: z.string().refine(isValidTxHash, "Invalid transaction hash.").optional(),
  ciphertext: z.string().min(12).max(8000),
  iv: z.string().min(8).max(128),
  salt: z.string().min(8).max(128),
  keyId: z.string().min(4).max(64),
});

export async function GET(request: NextRequest) {
  const rawAddress = request.nextUrl.searchParams.get("address");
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

  if (!targetAddress) {
    return NextResponse.json({
      memos: [],
      backend: getActivePersistenceBackend(),
    });
  }

  if (sessionWallet && rawAddress && sessionWallet !== targetAddress) {
    return NextResponse.json(
      { error: "Forbidden: authenticated wallet does not match requested inbox." },
      { status: 403 }
    );
  }

  const memos = await listEncryptedMemosForAddress(targetAddress);
  return NextResponse.json({
    memos,
    backend: getActivePersistenceBackend(),
  });
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`memos:${clientIp}`, 25, 60_000);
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
        { error: parsed.error.issues[0]?.message ?? "Invalid encrypted memo payload." },
        { status: 400 }
      );
    }

    const senderAddress = normalizeAddress(parsed.data.senderAddress);
    const recipientAddress = normalizeAddress(parsed.data.recipientAddress);
    const sessionWallet = await getAuthenticatedWallet();

    if (sessionWallet && sessionWallet !== senderAddress) {
      return NextResponse.json(
        { error: "Authenticated wallet does not match sender address." },
        { status: 403 }
      );
    }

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
      if (onChain.from.toLowerCase() !== senderAddress) {
        return NextResponse.json(
          { error: "Linked transaction sender does not match memo sender." },
          { status: 400 }
        );
      }
    }

    const memo = await createEncryptedMemo({
      senderAddress,
      recipientAddress,
      txHash: parsed.data.txHash ?? null,
      ciphertext: parsed.data.ciphertext,
      iv: parsed.data.iv,
      salt: parsed.data.salt,
      keyId: parsed.data.keyId,
    });

    return NextResponse.json(
      { memo, backend: getActivePersistenceBackend() },
      { status: 201 }
    );
  } catch (err) {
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
