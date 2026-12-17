import { describe, expect, it } from "vitest";
import { getAddress, parseEther } from "viem";
import {
  computeEqualSplitShares,
  isValidTxHash,
  normalizeAddress,
  parseQmsAmountWei,
  validateCustomSplitShares,
} from "@/lib/validation";

const ADDR_1 = "0x1111111111111111111111111111111111111111";
const ADDR_2 = "0x2222222222222222222222222222222222222222";
const ADDR_3 = "0x3333333333333333333333333333333333333333";

describe("Address, amount, and tx hash validation", () => {
  it("normalizes valid EVM addresses to lowercase and rejects invalid checksums", () => {
    const checksummed = getAddress("0xabcdef1234567890abcdef1234567890abcdef12");
    expect(normalizeAddress(checksummed)).toBe(
      "0xabcdef1234567890abcdef1234567890abcdef12"
    );
    expect(() =>
      normalizeAddress("0xAbCdEf1234567890AbCdEf1234567890AbCdEf12")
    ).toThrow(/Invalid EVM wallet/i);
  });

  it("rejects invalid addresses", () => {
    expect(() => normalizeAddress("0x123")).toThrow(/Invalid EVM wallet/i);
  });

  it("parses valid positive QMS amounts and rejects zero or malformed inputs", () => {
    expect(parseQmsAmountWei("1.5")).toBe(parseEther("1.5"));
    expect(() => parseQmsAmountWei("0")).toThrow(/greater than 0/i);
    expect(() => parseQmsAmountWei("-5")).toThrow(/valid positive/i);
    expect(() => parseQmsAmountWei("abc")).toThrow(/valid positive/i);
  });

  it("validates 32-byte transaction hashes", () => {
    expect(isValidTxHash(`0x${"a".repeat(64)}`)).toBe(true);
    expect(isValidTxHash("0x1234")).toBe(false);
  });
});

describe("Group Split calculations", () => {
  it("computes equal splits with exact wei conservation", () => {
    const total = 10n; // 10 wei across 3 participants => 4, 3, 3
    const shares = computeEqualSplitShares(total, [ADDR_1, ADDR_2, ADDR_3]);
    expect(shares.map((s) => s.shareWei)).toEqual([4n, 3n, 3n]);
    const sum = shares.reduce((acc, s) => acc + s.shareWei, 0n);
    expect(sum).toBe(total);
  });

  it("rejects duplicate participants or fewer than 2 participants", () => {
    expect(() => computeEqualSplitShares(parseEther("2"), [ADDR_1])).toThrow(
      /at least 2/i
    );
    expect(() =>
      computeEqualSplitShares(parseEther("2"), [ADDR_1, ADDR_1])
    ).toThrow(/Duplicate participant/i);
  });

  it("validates custom splits matching total exactly", () => {
    const shares = validateCustomSplitShares(parseEther("3"), [
      { address: ADDR_1, amount: "1.25" },
      { address: ADDR_2, amount: "1.75" },
    ]);
    expect(shares[0]?.shareWei).toBe(parseEther("1.25"));
    expect(shares[1]?.shareWei).toBe(parseEther("1.75"));
  });

  it("rejects custom splits whose sum does not equal total", () => {
    expect(() =>
      validateCustomSplitShares(parseEther("3"), [
        { address: ADDR_1, amount: "1.0" },
        { address: ADDR_2, amount: "1.5" },
      ])
    ).toThrow(/add up exactly/i);
  });
});
