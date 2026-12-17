import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getAddress, verifyMessage } from "viem";
import { QMS_TESTNET } from "@/config/network";

export const SESSION_COOKIE_NAME = "qms_pulse_session";
export const NONCE_COOKIE_NAME = "qms_pulse_nonce";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const NONCE_TTL_SECONDS = 60 * 5; // 5 minutes

function getSessionSecret(): string {
  const configured = process.env.QMS_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  const fallbackSeed =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "qms-pulse-local-dev-ephemeral-secret";
  return crypto.createHash("sha256").update(fallbackSeed).digest("hex");
}

export function buildSignInMessage(address: string, nonce: string, issuedAt: string): string {
  const checksummed = getAddress(address);
  return [
    "QMS Pulse Wallet Authentication",
    "",
    `Address: ${checksummed}`,
    `Chain ID: ${QMS_TESTNET.chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    "",
    "Signing this message verifies wallet ownership for QMS Pulse records. No transaction or gas fee is required.",
  ].join("\n");
}

export function generateNonce(): string {
  return crypto.randomBytes(16).toString("hex");
}

interface SessionPayload {
  address: string;
  exp: number;
}

interface NonceTokenPayload {
  address: string;
  nonce: string;
  exp: number;
}

export function signNonceToken(address: string, nonce: string): string {
  const payload: NonceTokenPayload = {
    address: address.toLowerCase(),
    nonce,
    exp: Math.floor(Date.now() / 1000) + NONCE_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`nonce:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyNonceToken(
  token: string | undefined,
  address: string,
  nonce: string
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`nonce:${encoded}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as NonceTokenPayload;
    if (
      parsed.address !== address.toLowerCase() ||
      parsed.nonce !== nonce ||
      !parsed.exp ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function signSessionToken(address: string): string {
  const payload: SessionPayload = {
    address: address.toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.address || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed.address.toLowerCase();
  } catch {
    return null;
  }
}

export async function getAuthenticatedWallet(): Promise<string | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(raw);
}

export async function verifyWalletSignature(params: {
  address: string;
  message: string;
  signature: `0x${string}`;
}): Promise<boolean> {
  try {
    const checksummed = getAddress(params.address);
    return await verifyMessage({
      address: checksummed,
      message: params.message,
      signature: params.signature,
    });
  } catch {
    return false;
  }
}
