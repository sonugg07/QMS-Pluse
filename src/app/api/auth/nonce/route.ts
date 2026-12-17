import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSignInMessage,
  generateNonce,
  NONCE_COOKIE_NAME,
  signNonceToken,
} from "@/lib/auth";
import { createAuthNonce } from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeAddress } from "@/lib/validation";

const nonceSchema = z.object({
  address: z.string().min(42).max(42),
});

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`nonce:${clientIp}`, 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many nonce requests. Please wait and retry." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = nonceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid wallet address payload." },
        { status: 400 }
      );
    }

    const address = normalizeAddress(parsed.data.address);
    const nonce = generateNonce();
    const issuedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();

    await createAuthNonce(address, nonce, expiresAt);
    const message = buildSignInMessage(address, nonce, issuedAt);

    const response = NextResponse.json({ nonce, message, expiresAt });
    response.cookies.set(NONCE_COOKIE_NAME, signNonceToken(address, nonce), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 5,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to issue nonce." },
      { status: 400 }
    );
  }
}
