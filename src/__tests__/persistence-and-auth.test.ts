// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  buildSignInMessage,
  generateNonce,
  signNonceToken,
  signSessionToken,
  verifyNonceToken,
  verifySessionToken,
  verifyWalletSignature,
} from "@/lib/auth";
import {
  consumeAuthNonce,
  createAuthNonce,
  createGroupBill,
  createPaymentRequest,
  DuplicatePaymentError,
  getGroupBillById,
  getPaymentRequestById,
  listGroupBillsForAddress,
  listPaymentRequestsForAddress,
  recordGroupSplitPayment,
  recordPaymentRequestSettlement,
} from "@/lib/persistence";
import { checkRateLimit, resetRateLimitBuckets } from "@/lib/rate-limit";

const TEST_PRIVATE_KEY =
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as const;

describe("Wallet signature auth, replay protection, and persistence", () => {
  let tempFile: string;

  beforeEach(() => {
    tempFile = path.join(
      os.tmpdir(),
      `qms-pulse-test-${Date.now()}-${Math.random().toString(16).slice(2)}.json`
    );
    process.env.QMS_LOCAL_STORE_PATH = tempFile;
    resetRateLimitBuckets();
  });

  afterEach(() => {
    delete process.env.QMS_LOCAL_STORE_PATH;
    if (fs.existsSync(tempFile)) {
      fs.unlinkSync(tempFile);
    }
  });

  it("verifies EIP-191 wallet signatures and enforces single-use nonce replay protection", async () => {
    const account = privateKeyToAccount(TEST_PRIVATE_KEY);
    const nonce = generateNonce();
    const message = buildSignInMessage(
      account.address,
      nonce,
      new Date().toISOString()
    );
    const signature = await account.signMessage({ message });

    expect(
      await verifyWalletSignature({
        address: account.address,
        message,
        signature,
      })
    ).toBe(true);

    await createAuthNonce(
      account.address,
      nonce,
      new Date(Date.now() + 60_000).toISOString()
    );

    // First consumption succeeds; replay attempt fails
    expect(await consumeAuthNonce(account.address, nonce)).toBe(true);
    expect(await consumeAuthNonce(account.address, nonce)).toBe(false);

    // Signed session token roundtrip
    const token = signSessionToken(account.address);
    expect(verifySessionToken(token)).toBe(account.address.toLowerCase());
    expect(verifySessionToken(`${token}tampered`)).toBeNull();

    // Signed nonce cookie roundtrip for serverless environments
    const nonceToken = signNonceToken(account.address, nonce);
    expect(verifyNonceToken(nonceToken, account.address, nonce)).toBe(true);
    expect(verifyNonceToken(nonceToken, account.address, "wrong-nonce")).toBe(
      false
    );
    expect(
      verifyNonceToken(
        nonceToken,
        "0x1111111111111111111111111111111111111111",
        nonce
      )
    ).toBe(false);
  });

  it("persists payment requests across sessions and prevents duplicate tx processing", async () => {
    const creator = "0x1111111111111111111111111111111111111111";
    const payer = "0x2222222222222222222222222222222222222222";
    const txHash = `0x${"1".repeat(64)}`;

    const created = await createPaymentRequest({
      creatorAddress: creator,
      recipientAddress: creator,
      amountWei: parseEther("2").toString(),
      description: "Test Invoice",
    });

    const reloaded = await getPaymentRequestById(created.id);
    expect(reloaded?.description).toBe("Test Invoice");

    // Partial payment (1 QMS of 2 QMS)
    const afterPartial = await recordPaymentRequestSettlement({
      id: created.id,
      txHash,
      fromAddress: payer,
      toAddress: creator,
      amountWei: parseEther("1").toString(),
      blockNumber: 100,
    });
    expect(afterPartial.status).toBe("partial");

    // Duplicate txHash must throw DuplicatePaymentError
    await expect(
      recordPaymentRequestSettlement({
        id: created.id,
        txHash,
        fromAddress: payer,
        toAddress: creator,
        amountWei: parseEther("1").toString(),
        blockNumber: 100,
      })
    ).rejects.toBeInstanceOf(DuplicatePaymentError);

    // Final payment settles request
    const afterFull = await recordPaymentRequestSettlement({
      id: created.id,
      txHash: `0x${"2".repeat(64)}`,
      fromAddress: payer,
      toAddress: creator,
      amountWei: parseEther("1").toString(),
      blockNumber: 101,
    });
    expect(afterFull.status).toBe("paid");

    const byWallet = await listPaymentRequestsForAddress(creator);
    expect(byWallet.length).toBe(1);
  });

  it("tracks Group Split partial/full settlements and prevents duplicate participant contributions", async () => {
    const creator = "0x1111111111111111111111111111111111111111";
    const p1 = "0x2222222222222222222222222222222222222222";
    const p2 = "0x3333333333333333333333333333333333333333";

    const bill = await createGroupBill({
      onchainBillId: null,
      contractAddress: null,
      creatorAddress: creator,
      recipientAddress: creator,
      title: "Team Lunch",
      description: "",
      splitMode: "equal",
      totalAmountWei: parseEther("2").toString(),
      creationTxHash: null,
      participants: [
        { address: p1, shareWei: parseEther("1").toString() },
        { address: p2, shareWei: parseEther("1").toString() },
      ],
    });

    const partial = await recordGroupSplitPayment({
      billId: bill.id,
      participantAddress: p1,
      txHash: `0x${"a".repeat(64)}`,
      fromAddress: p1,
      toAddress: creator,
      amountWei: parseEther("1").toString(),
      blockNumber: 55,
    });
    expect(partial.status).toBe("partial");

    // Same participant paying twice with new txHash must be rejected
    await expect(
      recordGroupSplitPayment({
        billId: bill.id,
        participantAddress: p1,
        txHash: `0x${"b".repeat(64)}`,
        fromAddress: p1,
        toAddress: creator,
        amountWei: parseEther("1").toString(),
        blockNumber: 56,
      })
    ).rejects.toBeInstanceOf(DuplicatePaymentError);

    const settled = await recordGroupSplitPayment({
      billId: bill.id,
      participantAddress: p2,
      txHash: `0x${"c".repeat(64)}`,
      fromAddress: p2,
      toAddress: creator,
      amountWei: parseEther("1").toString(),
      blockNumber: 57,
    });
    expect(settled.status).toBe("settled");

    const reloaded = await getGroupBillById(bill.id);
    expect(reloaded?.status).toBe("settled");
    expect((await listGroupBillsForAddress(p2)).length).toBe(1);
  });

  it("enforces sliding-window rate limits", () => {
    expect(checkRateLimit("k1", 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit("k1", 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit("k1", 2, 60_000).allowed).toBe(false);
  });
});
