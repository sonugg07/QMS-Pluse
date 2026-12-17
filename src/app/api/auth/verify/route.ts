import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  NONCE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyNonceToken,
  verifyWalletSignature,
} from "@/lib/auth";
import { consumeAuthNonce, upsertUserProfile } from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase";
import { normalizeAddress } from "@/lib/validation";

const verifySchema = z.object({
  address: z.string().min(42).max(42),
  nonce: z.string().min(16).max(128),
  message: z.string().min(20).max(2000),
  signature: z.string().regex(/^0x[a-fA-F0-9]+$/),
});

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`verify:${clientIp}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many authentication attempts." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid signature verification request." },
        { status: 400 }
      );
    }

    const address = normalizeAddress(parsed.data.address);
    const { nonce, message, signature } = parsed.data;

    if (!message.includes(`Nonce: ${nonce}`)) {
      return NextResponse.json(
        { error: "Signed message does not match issued nonce." },
        { status: 400 }
      );
    }

    const signatureOk = await verifyWalletSignature({
      address,
      message,
      signature: signature as `0x${string}`,
    });
    if (!signatureOk) {
      return NextResponse.json(
        { error: "Wallet signature verification failed." },
        { status: 401 }
      );
    }

    const storeConsumed = await consumeAuthNonce(address, nonce);
    const cookieNonceValid =
      !isSupabaseConfigured() &&
      verifyNonceToken(
        request.cookies.get(NONCE_COOKIE_NAME)?.value,
        address,
        nonce
      );

    if (!storeConsumed && !cookieNonceValid) {
      return NextResponse.json(
        { error: "Nonce is invalid, expired, or already used." },
        { status: 401 }
      );
    }

    await upsertUserProfile(address);

    const token = signSessionToken(address);
    const response = NextResponse.json({ address });
    response.cookies.set(NONCE_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Authentication verification error.",
      },
      { status: 500 }
    );
  }
}
