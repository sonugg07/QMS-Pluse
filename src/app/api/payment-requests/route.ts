import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedWallet } from "@/lib/auth";
import {
  createPaymentRequest,
  getActivePersistenceBackend,
  listPaymentRequestsForAddress,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeAddress, parseQmsAmountWei } from "@/lib/validation";

export const dynamic = "force-dynamic";

const createRequestSchema = z.object({
  recipientAddress: z.string().min(42).max(42),
  amountQms: z.string().min(1).max(40),
  description: z.string().max(240).default(""),
});

export async function GET(request: NextRequest) {
  const rawAddress = request.nextUrl.searchParams.get("address");
  if (!rawAddress) {
    return NextResponse.json(
      { error: "address query parameter is required." },
      { status: 400 }
    );
  }

  try {
    const address = normalizeAddress(rawAddress);
    const items = await listPaymentRequestsForAddress(address);
    return NextResponse.json({
      items,
      backend: getActivePersistenceBackend(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid address." },
      { status: 400 }
    );
  }
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`create-pr:${clientIp}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429 }
    );
  }

  const authenticated = await getAuthenticatedWallet();
  if (!authenticated) {
    return NextResponse.json(
      {
        error:
          "Wallet signature verification required. Sign in with your wallet first.",
      },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payment request." },
        { status: 400 }
      );
    }

    const recipientAddress = normalizeAddress(parsed.data.recipientAddress);
    const amountWei = parseQmsAmountWei(parsed.data.amountQms);

    const record = await createPaymentRequest({
      creatorAddress: authenticated,
      recipientAddress,
      amountWei: amountWei.toString(),
      description: parsed.data.description,
    });

    return NextResponse.json(
      { item: record, backend: getActivePersistenceBackend() },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create request." },
      { status: 400 }
    );
  }
}
