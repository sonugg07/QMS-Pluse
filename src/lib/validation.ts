import { getAddress, isAddress, parseEther, type Address } from "viem";

export function normalizeAddress(address: string): Address {
  if (!isAddress(address.trim())) {
    throw new Error("Invalid EVM wallet address.");
  }
  return getAddress(address.trim()).toLowerCase() as Address;
}

export function isValidTxHash(value: string): value is `0x${string}` {
  return /^0x[a-fA-F0-9]{64}$/.test(value.trim());
}

/**
 * Parses a positive QMS amount string into wei. Throws a user-friendly error on invalid input.
 */
export function parseQmsAmountWei(raw: string): bigint {
  const trimmed = raw.trim();
  if (!trimmed || !/^\d+(\.\d{1,18})?$/.test(trimmed)) {
    throw new Error("Enter a valid positive QMS amount (up to 18 decimals).");
  }
  const wei = parseEther(trimmed);
  if (wei <= 0n) {
    throw new Error("Amount must be greater than 0 QMS.");
  }
  return wei;
}

export interface SplitShareEntry {
  address: Address;
  shareWei: bigint;
}

/**
 * Splits totalWei equally across participants with exact wei conservation
 * (any remainder wei is distributed 1 wei each to the first participants).
 */
export function computeEqualSplitShares(
  totalWei: bigint,
  rawParticipants: string[]
): SplitShareEntry[] {
  if (totalWei <= 0n) {
    throw new Error("Total bill amount must be greater than 0 QMS.");
  }
  if (rawParticipants.length < 2) {
    throw new Error("Group Split requires at least 2 participants.");
  }

  const normalized = rawParticipants.map((addr) => normalizeAddress(addr));
  const unique = new Set(normalized);
  if (unique.size !== normalized.length) {
    throw new Error("Duplicate participant addresses are not allowed.");
  }

  const count = BigInt(normalized.length);
  const baseShare = totalWei / count;
  if (baseShare <= 0n) {
    throw new Error("Total amount is too small to split across participants.");
  }
  const remainder = totalWei % count;

  return normalized.map((address, idx) => ({
    address,
    shareWei: baseShare + (BigInt(idx) < remainder ? 1n : 0n),
  }));
}

export function validateCustomSplitShares(
  totalWei: bigint,
  entries: Array<{ address: string; amount: string }>
): SplitShareEntry[] {
  if (totalWei <= 0n) {
    throw new Error("Total bill amount must be greater than 0 QMS.");
  }
  if (entries.length < 2) {
    throw new Error("Group Split requires at least 2 participants.");
  }

  const seen = new Set<string>();
  const parsed: SplitShareEntry[] = [];
  let sum = 0n;

  for (const entry of entries) {
    const address = normalizeAddress(entry.address);
    if (seen.has(address)) {
      throw new Error(`Duplicate participant address: ${address}`);
    }
    seen.add(address);

    const shareWei = parseQmsAmountWei(entry.amount);
    sum += shareWei;
    parsed.push({ address, shareWei });
  }

  if (sum !== totalWei) {
    throw new Error(
      "Custom participant shares must add up exactly to the total bill amount."
    );
  }

  return parsed;
}
