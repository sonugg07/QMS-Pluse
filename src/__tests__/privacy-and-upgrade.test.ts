// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseEther } from "viem";
import {
  decryptPrivateContent,
  encryptPrivateContent,
  generateShareSecret,
} from "@/lib/privacy-crypto";
import {
  createEncryptedMemo,
  createPrivateInvoice,
  DuplicatePaymentError,
  getPrivateInvoiceById,
  getUserPreferences,
  listEncryptedMemosForAddress,
  listGovernanceActivityForAddress,
  listPrivateInvoicesForAddress,
  listStrategyRecordsForAddress,
  recordGovernanceEntry,
  recordPrivateInvoiceSettlement,
  recordStrategyEntry,
  saveUserPreferences,
} from "@/lib/persistence";

const SENDER = "0x1111111111111111111111111111111111111111";
const RECIPIENT = "0x2222222222222222222222222222222222222222";
const OTHER = "0x3333333333333333333333333333333333333333";

describe("Client-side AES-256-GCM encryption & key binding", () => {
  it("encrypts and decrypts private memo content and rejects wrong keys or unauthorized addresses", async () => {
    const secret = generateShareSecret();
    const plaintext = "Confidential audit invoice #42";

    const envelope = await encryptPrivateContent({
      plaintext,
      secret,
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
    });

    expect(envelope.algorithm).toBe("AES-GCM-256");
    expect(envelope.ciphertext).not.toContain("Confidential");

    const decrypted = await decryptPrivateContent({
      ciphertext: envelope.ciphertext,
      iv: envelope.iv,
      salt: envelope.salt,
      secret,
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
    });
    expect(decrypted).toBe(plaintext);

    await expect(
      decryptPrivateContent({
        ciphertext: envelope.ciphertext,
        iv: envelope.iv,
        salt: envelope.salt,
        secret: "wrong-passphrase",
        senderAddress: SENDER,
        recipientAddress: RECIPIENT,
      })
    ).rejects.toThrow(/Decryption failed/i);

    await expect(
      decryptPrivateContent({
        ciphertext: envelope.ciphertext,
        iv: envelope.iv,
        salt: envelope.salt,
        secret,
        senderAddress: SENDER,
        recipientAddress: OTHER,
      })
    ).rejects.toThrow(/Decryption failed/i);
  });
});

describe("Persistence for memos, private invoices, strategy, governance, and preferences", () => {
  let tempFile: string;

  beforeEach(() => {
    tempFile = path.join(
      os.tmpdir(),
      `qms-pulse-upgrade-${Date.now()}-${Math.random().toString(16).slice(2)}.json`
    );
    process.env.QMS_LOCAL_STORE_PATH = tempFile;
  });

  afterEach(() => {
    delete process.env.QMS_LOCAL_STORE_PATH;
    if (fs.existsSync(tempFile)) {
      fs.unlinkSync(tempFile);
    }
  });

  it("persists encrypted memos and private invoices with duplicate settlement protection", async () => {
    const memo = await createEncryptedMemo({
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
      txHash: `0x${"a".repeat(64)}`,
      ciphertext: "encrypted-b64-payload",
      iv: "iv-b64-value",
      salt: "salt-b64-value",
      keyId: "abc123",
    });

    const memos = await listEncryptedMemosForAddress(RECIPIENT);
    expect(memos.some((m) => m.id === memo.id)).toBe(true);

    const invoice = await createPrivateInvoice({
      creatorAddress: RECIPIENT,
      payerAddress: SENDER,
      recipientAddress: RECIPIENT,
      amountWei: parseEther("3").toString(),
      encryptedPayload: "cipher-invoice-payload",
      iv: "iv-b64-value",
      salt: "salt-b64-value",
    });

    const loaded = await getPrivateInvoiceById(invoice.id);
    expect(loaded?.status).toBe("pending");

    const settlementHash = `0x${"b".repeat(64)}`;
    const settled = await recordPrivateInvoiceSettlement({
      id: invoice.id,
      txHash: settlementHash,
      fromAddress: SENDER,
      toAddress: RECIPIENT,
      amountWei: parseEther("3").toString(),
      blockNumber: 1200,
    });
    expect(settled.status).toBe("paid");

    await expect(
      recordPrivateInvoiceSettlement({
        id: invoice.id,
        txHash: settlementHash,
        fromAddress: SENDER,
        toAddress: RECIPIENT,
        amountWei: parseEther("3").toString(),
        blockNumber: 1200,
      })
    ).rejects.toThrow(DuplicatePaymentError);

    const list = await listPrivateInvoicesForAddress(SENDER);
    expect(list[0]?.status).toBe("paid");
  });

  it("persists verified strategy records, governance actions, and user preferences", async () => {
    const contractAddr = "0x4444444444444444444444444444444444444444";

    await recordStrategyEntry({
      walletAddress: SENDER,
      contractAddress: contractAddr,
      strategyId: "1",
      amountWei: parseEther("5").toString(),
      lockDurationSeconds: 30 * 86_400,
      termsSummary: "30-Day Lock Strategy",
      depositTxHash: `0x${"c".repeat(64)}`,
      rewardWei: "0",
      unlockAtIso: new Date(Date.now() + 86_400_000).toISOString(),
    });

    const strategies = await listStrategyRecordsForAddress(SENDER);
    expect(strategies).toHaveLength(1);
    expect(strategies[0]?.terms_summary).toBe("30-Day Lock Strategy");

    await recordGovernanceEntry({
      walletAddress: SENDER,
      contractAddress: contractAddr,
      actionType: "vote",
      proposalId: "1",
      support: 1,
      amountWei: "0",
      txHash: `0x${"d".repeat(64)}`,
      blockNumber: 1205,
    });

    const govHistory = await listGovernanceActivityForAddress(SENDER);
    expect(govHistory).toHaveLength(1);
    expect(govHistory[0]?.action_type).toBe("vote");

    await saveUserPreferences({
      walletAddress: SENDER,
      displayName: "Validator Alpha",
      backupRpcUrl: "https://backup.qms.example",
      compactAddresses: false,
      strategyAlerts: true,
    });

    const prefs = await getUserPreferences(SENDER);
    expect(prefs.display_name).toBe("Validator Alpha");
    expect(prefs.backup_rpc_url).toBe("https://backup.qms.example");
    expect(prefs.compact_addresses).toBe(false);
  });
});
