/**
 * Client-side Web Crypto AES-256-GCM encryption utilities for QMS Pay
 * Encrypted Payment Memos and Private Invoices.
 *
 * Security model:
 * - Plaintext memos and invoice details are encrypted locally in the browser using
 *   PBKDF2-SHA256 (120,000 iterations) -> AES-256-GCM before any network request.
 * - Secret keys / passphrases are NEVER sent to the backend or written on-chain.
 * - Standard EVM wallet signatures are NOT claimed as post-quantum proofs.
 */

const PBKDF2_ITERATIONS = 120_000;

export interface EncryptedEnvelope {
  algorithm: "AES-GCM-256";
  ciphertext: string;
  iv: string;
  salt: string;
  keyId: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
}

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis === "undefined" || !globalThis.crypto?.subtle) {
    throw new Error("Web Crypto API is unavailable in this environment.");
  }
  return globalThis.crypto.subtle;
}

export function generateShareSecret(byteLength = 18): string {
  if (typeof globalThis === "undefined" || !globalThis.crypto) {
    throw new Error("Crypto random generator unavailable.");
  }
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

const ACCESS_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // 32 chars (5 bits/char)

/**
 * Generates a high-entropy (125-bit) one-time access code formatted as QMS-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX.
 */
export function generateOneTimeAccessCode(): string {
  if (typeof globalThis === "undefined" || !globalThis.crypto) {
    throw new Error("Crypto random generator unavailable.");
  }
  const bytes = new Uint8Array(25);
  globalThis.crypto.getRandomValues(bytes);
  let chars = "";
  for (let i = 0; i < bytes.length; i++) {
    chars += ACCESS_CODE_ALPHABET[bytes[i]! & 31]!;
  }
  return `QMS-${chars.slice(0, 5)}-${chars.slice(5, 10)}-${chars.slice(10, 15)}-${chars.slice(15, 20)}-${chars.slice(20, 25)}`;
}

export function generateMemoIdHex(): `0x${string}` {
  if (typeof globalThis === "undefined" || !globalThis.crypto) {
    throw new Error("Crypto random generator unavailable.");
  }
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `0x${hex}`;
}

/**
 * Computes a recipient-bound SHA-256 commitment for a one-time access code.
 * Sent to the server instead of the raw access code so raw secrets never leave the browser.
 */
export async function deriveAccessCodeCommitment(input: {
  memoId: string;
  recipientAddress: string;
  accessCode: string;
}): Promise<`0x${string}`> {
  const subtle = getSubtleCrypto();
  const payload = `qms-memo-redeem-v1|${input.memoId.trim().toLowerCase()}|${input.recipientAddress.trim().toLowerCase()}|${input.accessCode.trim()}`;
  const digest = new Uint8Array(
    await subtle.digest("SHA-256", new TextEncoder().encode(payload))
  );
  const hex = Array.from(digest)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `0x${hex}`;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  senderAddress: string,
  recipientAddress: string
): Promise<{ key: CryptoKey; keyId: string }> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();

  // Bind key derivation to normalized sender & recipient pair + passphrase
  const material = `${passphrase.trim()}|${senderAddress.toLowerCase()}|${recipientAddress.toLowerCase()}`;
  const baseKey = await subtle.importKey(
    "raw",
    encoder.encode(material),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  const key = await subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  const fingerprintBytes = new Uint8Array(
    await subtle.digest(
      "SHA-256",
      encoder.encode(`qms-key-id:${bytesToBase64(salt)}:${senderAddress.toLowerCase()}`)
    )
  );
  const keyId = Array.from(fingerprintBytes.slice(0, 6))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return { key, keyId };
}

export async function encryptPrivateContent(input: {
  plaintext: string;
  secret: string;
  senderAddress: string;
  recipientAddress: string;
}): Promise<EncryptedEnvelope> {
  const trimmedPlaintext = input.plaintext.trim();
  const trimmedSecret = input.secret.trim();
  if (!trimmedPlaintext) {
    throw new Error("Enter message or invoice content to encrypt.");
  }
  if (trimmedSecret.length < 6) {
    throw new Error(
      "Encryption passphrase or key must be at least 6 characters."
    );
  }

  const subtle = getSubtleCrypto();
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const { key, keyId } = await deriveAesKey(
    trimmedSecret,
    salt,
    input.senderAddress,
    input.recipientAddress
  );

  const encoded = new TextEncoder().encode(trimmedPlaintext);
  const encryptedBuf = await subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    encoded
  );

  return {
    algorithm: "AES-GCM-256",
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
    keyId,
  };
}

export async function decryptPrivateContent(input: {
  ciphertext: string;
  iv: string;
  salt: string;
  secret: string;
  senderAddress: string;
  recipientAddress: string;
}): Promise<string> {
  const trimmedSecret = input.secret.trim();
  if (!trimmedSecret) {
    throw new Error("Enter the decryption passphrase or share key.");
  }

  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(input.salt);
  const iv = base64ToBytes(input.iv);
  const cipherBytes = base64ToBytes(input.ciphertext);

  const { key } = await deriveAesKey(
    trimmedSecret,
    salt,
    input.senderAddress,
    input.recipientAddress
  );

  try {
    const plainBuf = await subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(cipherBytes)
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    throw new Error(
      "Decryption failed. Verify the secret passphrase and authorized sender/recipient addresses."
    );
  }
}

function encodeUrlSafeJson(payload: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return bytesToBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decodeUrlSafeJson<T>(token: string): T | null {
  try {
    const b64 = token.trim().replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "===".slice((b64.length + 3) % 4);
    const bytes = base64ToBytes(padded);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

export interface SharedBoxEnvelope {
  memoId: string;
  contract?: string;
  sender: string;
  recipient: string;
  ciphertext: string;
  iv: string;
  salt: string;
  /** Embedded inside the client-only URL #fragment (never sent to servers or on-chain). */
  code?: string;
  txHash?: string | null;
  expiresAt?: string | null;
}

export function encodeShareBox(payload: SharedBoxEnvelope): string {
  return encodeUrlSafeJson(payload);
}

export function decodeShareBox(token: string): SharedBoxEnvelope | null {
  const parsed = decodeUrlSafeJson<SharedBoxEnvelope>(token);
  if (!parsed?.memoId || !parsed?.ciphertext || !parsed?.iv || !parsed?.salt) {
    return null;
  }
  return parsed;
}

export interface PrivateInvoiceSharePayload {
  id: string;
  creator: string;
  recipient: string;
  payer: string | null;
  amountWei: string;
  encryptedPayload: string;
  iv: string;
  salt: string;
  publicSummary: string;
  createdAt: string;
}

export function encodePrivateInvoiceFragment(
  payload: PrivateInvoiceSharePayload
): string {
  return encodeUrlSafeJson(payload);
}

export function decodePrivateInvoiceFragment(
  token: string
): PrivateInvoiceSharePayload | null {
  const parsed = decodeUrlSafeJson<PrivateInvoiceSharePayload>(token);
  if (
    !parsed?.id ||
    !parsed?.creator ||
    !parsed?.recipient ||
    !parsed?.amountWei ||
    !parsed?.encryptedPayload ||
    !parsed?.iv ||
    !parsed?.salt
  ) {
    return null;
  }
  return parsed;
}

export function parseMemoShareLink(rawInput: string): {
  memoId: string | null;
  contract: string | null;
  box: SharedBoxEnvelope | null;
} | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (
    !trimmed.includes("memoId=") &&
    !trimmed.includes("#box=") &&
    !trimmed.startsWith("box=")
  ) {
    return null;
  }

  try {
    const normalizedUrl = trimmed.startsWith("http")
      ? trimmed
      : trimmed.startsWith("#")
        ? `https://qms.local/pay${trimmed}`
        : trimmed.startsWith("box=")
          ? `https://qms.local/pay#${trimmed}`
          : `https://qms.local/${trimmed.replace(/^\/+/, "")}`;

    const parsedUrl = new URL(normalizedUrl);
    const memoIdParam = parsedUrl.searchParams.get("memoId");
    const contractParam = parsedUrl.searchParams.get("contract");
    const boxToken = parsedUrl.hash.includes("box=")
      ? new URLSearchParams(parsedUrl.hash.slice(1)).get("box")
      : null;
    const box = boxToken ? decodeShareBox(boxToken) : null;

    return {
      memoId: box?.memoId ?? memoIdParam ?? null,
      contract: box?.contract ?? contractParam ?? null,
      box,
    };
  } catch {
    return null;
  }
}
