import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedWallet } from "@/lib/auth";
import {
  createPrivateInvoice,
  getActivePersistenceBackend,
  listPrivateInvoicesForAddress,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeAddress, parseQmsAmountWei } from "@/lib/validation";

export const dynamic = "force-dynamic";

const createInvoiceSchema = z.object({
  creatorAddress: z.string().min(42).max(42),
  recipientAddress: z.string().min(42).max(42),
  payerAddress: z.string().min(42).max(42).optional().nullable(),
  amount: z.string().min(1),
  encryptedPayload: z.string().min(12).max(12000),
  iv: z.string().min(8).max(128),
  salt: z.string().min(8).max(128),
  publicSummary: z.string().max(80).optional(),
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
      invoices: [],
      backend: getActivePersistenceBackend(),
    });
  }

  const invoices = await listPrivateInvoicesForAddress(targetAddress);
  return NextResponse.json({
    invoices,
    backend: getActivePersistenceBackend(),
  });
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`invoices:${clientIp}`, 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded while creating private invoice." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = createInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid private invoice payload." },
        { status: 400 }
      );
    }

    const creatorAddress = normalizeAddress(parsed.data.creatorAddress);
    const recipientAddress = normalizeAddress(parsed.data.recipientAddress);
    const payerAddress = parsed.data.payerAddress
      ? normalizeAddress(parsed.data.payerAddress)
      : null;

    const sessionWallet = await getAuthenticatedWallet();
    if (sessionWallet && sessionWallet !== creatorAddress) {
      return NextResponse.json(
        { error: "Authenticated wallet does not match invoice creator." },
        { status: 403 }
      );
    }

    const amountWei = parseQmsAmountWei(parsed.data.amount);

    const invoice = await createPrivateInvoice({
      creatorAddress,
      payerAddress,
      recipientAddress,
      amountWei: amountWei.toString(),
      encryptedPayload: parsed.data.encryptedPayload,
      iv: parsed.data.iv,
      salt: parsed.data.salt,
      publicSummary: parsed.data.publicSummary,
    });

    return NextResponse.json(
      { invoice, backend: getActivePersistenceBackend() },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to create private invoice.",
      },
      { status: 400 }
    );
  }
}
