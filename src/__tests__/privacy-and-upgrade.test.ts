// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseEther, toFunctionSelector, type Abi, type AbiFunction } from "viem";
import { classifyExplorerTransaction } from "@/lib/activity-classifier";
import {
  decodePrivateInvoiceFragment,
  decodeShareBox,
  decryptPrivateContent,
  deriveAccessCodeCommitment,
  encodePrivateInvoiceFragment,
  encodeShareBox,
  encryptPrivateContent,
  generateMemoIdHex,
  generateOneTimeAccessCode,
  generateShareSecret,
  parseMemoShareLink,
} from "@/lib/privacy-crypto";
import {
  CANONICAL_QMS_TOKENS,
  formatTokenUnits,
  parseTokenAmountUnits,
} from "@/config/tokens";
import {
  QMS_GOVERNANCE_REWARDS_ABI,
} from "@/contracts/qmsGovernanceRewards";
import {
  QMS_MEMO_ESCROW_ABI,
  QMS_MEMO_ESCROW_BYTECODE,
} from "@/contracts/qmsMemoEscrow";
import {
  QMS_STRATEGY_VAULT_ABI,
} from "@/contracts/qmsStrategyVault";
import {
  createEncryptedMemo,
  createPrivateInvoice,
  DuplicatePaymentError,
  getPrivateInvoiceById,
  getUserPreferences,
  listEncryptedMemoEscrowRecords,
  listEncryptedMemosForAddress,
  listGovernanceActivityForAddress,
  listPrivateInvoicesForAddress,
  listStrategyRecordsForAddress,
  recordGovernanceEntry,
  recordMemoEscrowSettlement,
  recordPrivateInvoiceSettlement,
  recordStrategyEntry,
  redeemEncryptedMemoCode,
  sanitizeEncryptedMemo,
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

  it("enforces atomic single-use access code redemption, expiry, wallet binding, and race protection", async () => {
    const memoId = generateMemoIdHex();
    const accessCode = generateOneTimeAccessCode();
    expect(accessCode).toMatch(/^QMS-[A-Z0-9]{5}(-[A-Z0-9]{5}){4}$/);

    const plaintext = "Private multi-token payout details #77";
    const envelope = await encryptPrivateContent({
      plaintext,
      secret: accessCode,
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
    });
    const validCommitment = await deriveAccessCodeCommitment({
      memoId,
      recipientAddress: RECIPIENT,
      accessCode,
    });
    const wrongCommitment = await deriveAccessCodeCommitment({
      memoId,
      recipientAddress: RECIPIENT,
      accessCode: "QMS-WRONG-00000-00000-00000-00000",
    });

    const created = await createEncryptedMemo({
      memoId,
      contractAddress: "0x5555555555555555555555555555555555555555",
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
      txHash: `0x${"e".repeat(64)}`,
      ...envelope,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      accessCodeCommitment: validCommitment,
      hasPayment: true,
      paymentToken: "0xDd4D61DF875cc613E1372c78827a5F4C2741bf11",
      paymentSymbol: "USDC",
      paymentName: "USD Coin",
      paymentDecimals: 6,
      paymentAmountWei: "25000000",
    });

    // Sanitized output must never leak access_code_hash
    const sanitized = sanitizeEncryptedMemo(created);
    expect("access_code_hash" in sanitized).toBe(false);
    expect(sanitized.code_status).toBe("unused");
    expect(sanitized.payment_status).toBe("locked");

    // 1. Unauthorized wallet cannot redeem and does NOT burn the code
    const unauthRes = await redeemEncryptedMemoCode({
      idOrMemoId: memoId,
      recipientAddress: OTHER,
      redeemCommitment: validCommitment,
    });
    expect(unauthRes.status).toBe("unauthorized");

    // 2. Wrong code by authorized recipient does NOT burn the code
    const wrongRes = await redeemEncryptedMemoCode({
      idOrMemoId: memoId,
      recipientAddress: RECIPIENT,
      redeemCommitment: wrongCommitment,
    });
    expect(wrongRes.status).toBe("invalid_code");

    // 3. Simultaneous race: only ONE concurrent redemption wins, the other gets already_used
    const [raceA, raceB] = await Promise.all([
      redeemEncryptedMemoCode({
        idOrMemoId: memoId,
        recipientAddress: RECIPIENT,
        redeemCommitment: validCommitment,
      }),
      redeemEncryptedMemoCode({
        idOrMemoId: memoId,
        recipientAddress: RECIPIENT,
        redeemCommitment: validCommitment,
      }),
    ]);

    const statuses = [raceA.status, raceB.status].sort();
    expect(statuses).toEqual(["already_used", "redeemed"]);

    const winner = raceA.status === "redeemed" ? raceA : raceB;
    if (winner.status !== "redeemed") {
      throw new Error("Expected one concurrent redemption winner.");
    }
    const decrypted = await decryptPrivateContent({
      ciphertext: winner.memo.ciphertext,
      iv: winner.memo.iv,
      salt: winner.memo.salt,
      secret: accessCode,
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
    });
    expect(decrypted).toBe(plaintext);

    // 4. Subsequent replay fails permanently
    const replayRes = await redeemEncryptedMemoCode({
      idOrMemoId: memoId,
      recipientAddress: RECIPIENT,
      redeemCommitment: validCommitment,
    });
    expect(replayRes.status).toBe("already_used");

    // 5. Payment claim is tracked separately and cannot be settled twice
    const claimed = await recordMemoEscrowSettlement({
      idOrMemoId: memoId,
      action: "claim",
      txHash: `0x${"f".repeat(64)}`,
    });
    expect(claimed.payment_status).toBe("claimed");

    await expect(
      recordMemoEscrowSettlement({
        idOrMemoId: memoId,
        action: "claim",
        txHash: `0x${"9".repeat(64)}`,
      })
    ).rejects.toThrow(DuplicatePaymentError);

    const escrowRecords = await listEncryptedMemoEscrowRecords();
    expect(escrowRecords.some((r) => r.memo_id === memoId && r.payment_status === "claimed")).toBe(true);
  });

  it("rejects expired access codes cleanly without burning unused status", async () => {
    const memoId = generateMemoIdHex();
    const accessCode = generateOneTimeAccessCode();
    const envelope = await encryptPrivateContent({
      plaintext: "Expired secret note",
      secret: accessCode,
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
    });
    const commitment = await deriveAccessCodeCommitment({
      memoId,
      recipientAddress: RECIPIENT,
      accessCode,
    });

    await createEncryptedMemo({
      memoId,
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
      txHash: null,
      ...envelope,
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
      accessCodeCommitment: commitment,
    });

    const expiredRes = await redeemEncryptedMemoCode({
      idOrMemoId: memoId,
      recipientAddress: RECIPIENT,
      redeemCommitment: commitment,
    });
    expect(expiredRes.status).toBe("expired");
  });

  it("validates multi-token decimal conversions and compiled QmsMemoEscrow contract artifacts", () => {
    expect(CANONICAL_QMS_TOKENS.map((t) => t.symbol)).toEqual([
      "QMS",
      "USDC",
      "USDT",
      "WETH",
      "WBTC",
      "WQMS",
    ]);

    expect(parseTokenAmountUnits("12.5", 6)).toBe(12_500_000n);
    expect(parseTokenAmountUnits("0.015", 8)).toBe(1_500_000n);
    expect(formatTokenUnits("25000000", 6, 4)).toBe("25");
    expect(() => parseTokenAmountUnits("0", 6)).toThrow();
    expect(() => parseTokenAmountUnits("1.1234567", 6)).toThrow();

    expect(QMS_MEMO_ESCROW_BYTECODE.startsWith("0x")).toBe(true);
    const fnNames = QMS_MEMO_ESCROW_ABI.filter((x) => x.type === "function").map(
      (x) => x.name
    );
    expect(fnNames).toEqual(
      expect.arrayContaining([
        "protocolVersion",
        "createMemo",
        "redeemAccessCode",
        "claimPayment",
        "refundExpiredPayment",
        "getMemo",
        "getEncryptedEnvelope",
        "getEffectiveStatus",
        "getMemoIdsSlice",
      ])
    );
  });

  it("supports both Method 1 (code-only cross-browser) and Method 2 (Share Link one-click) with single-use enforcement", async () => {
    const memoId = generateMemoIdHex();
    const contractAddr = "0x4444444444444444444444444444444444444444";
    const accessCode = "everything";
    const plaintext = "Pay 0.02 USDC to contractor";

    const envelope = await encryptPrivateContent({
      plaintext,
      secret: accessCode,
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
    });

    // Method 2: Share Link round-trip encodes & parses memoId, contract, envelope, and code
    const token = encodeShareBox({
      memoId,
      contract: contractAddr,
      sender: SENDER.toLowerCase(),
      recipient: RECIPIENT.toLowerCase(),
      ciphertext: envelope.ciphertext,
      iv: envelope.iv,
      salt: envelope.salt,
      code: accessCode,
      expiresAt: null,
    });
    const shareUrl = `https://qms-pluse.vercel.app/pay?tab=memo&contract=${contractAddr}&memoId=${memoId}#box=${token}`;
    const parsedLink = parseMemoShareLink(shareUrl);

    expect(parsedLink).not.toBeNull();
    expect(parsedLink?.memoId).toBe(memoId);
    expect(parsedLink?.contract).toBe(contractAddr);
    expect(parsedLink?.box?.code).toBe(accessCode);
    expect(decodeShareBox(token)?.ciphertext).toBe(envelope.ciphertext);

    // Decrypt directly from the Share Link box without re-entering the code manually
    const boxDecrypted = await decryptPrivateContent({
      ciphertext: parsedLink!.box!.ciphertext,
      iv: parsedLink!.box!.iv,
      salt: parsedLink!.box!.salt,
      secret: parsedLink!.box!.code!,
      senderAddress: parsedLink!.box!.sender,
      recipientAddress: parsedLink!.box!.recipient,
    });
    expect(boxDecrypted).toBe(plaintext);

    // Persistence single-use parity: once redeemed via Share Link, Code-only cannot reuse it (and vice versa)
    const commitment = await deriveAccessCodeCommitment({
      memoId,
      recipientAddress: RECIPIENT,
      accessCode,
    });
    await createEncryptedMemo({
      memoId,
      contractAddress: contractAddr,
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
      txHash: null,
      ...envelope,
      expiresAt: null,
      accessCodeCommitment: commitment,
    });

    const firstRedeem = await redeemEncryptedMemoCode({
      idOrMemoId: memoId,
      recipientAddress: RECIPIENT,
      redeemCommitment: commitment,
    });
    expect(firstRedeem.status).toBe("redeemed");

    const secondAttempt = await redeemEncryptedMemoCode({
      idOrMemoId: memoId,
      recipientAddress: RECIPIENT,
      redeemCommitment: commitment,
    });
    expect(secondAttempt.status).toBe("already_used");
  });

  it("classifies explorer transactions into governance, strategy, and payments via ABI selectors and method names", () => {
    const findSelector = (abi: Abi, name: string) => {
      const fn = abi.find(
        (x): x is AbiFunction => x.type === "function" && x.name === name
      )!;
      return toFunctionSelector(fn);
    };

    const voteSel = findSelector(QMS_GOVERNANCE_REWARDS_ABI as Abi, "castVote");
    const stratSel = findSelector(QMS_STRATEGY_VAULT_ABI as Abi, "createStrategy");
    const memoSel = findSelector(QMS_MEMO_ESCROW_ABI as Abi, "redeemAccessCode");

    const baseTx = {
      hash: `0x${"a".repeat(64)}`,
      blockNumber: 100,
      timestamp: new Date().toISOString(),
      from: SENDER,
      to: OTHER,
      valueWei: "0",
      feeWei: null,
      status: "ok",
      method: null,
      confirmations: 1,
      finality: "confirmed",
    };

    expect(
      classifyExplorerTransaction({ ...baseTx, methodSelector: voteSel }).category
    ).toBe("governance");
    expect(
      classifyExplorerTransaction({ ...baseTx, methodSelector: stratSel }).category
    ).toBe("strategy");
    expect(
      classifyExplorerTransaction({ ...baseTx, methodSelector: memoSel }).category
    ).toBe("payments");
    expect(
      classifyExplorerTransaction({ ...baseTx, method: "claimReward" }).category
    ).toBe("governance");
  });

  it("supports portable private invoice fragments and cold-container settlement re-hydration without double payment", async () => {
    const customId = "47567d90-a525-46be-88f4-e06b254e2a48";
    const secret = generateShareSecret();
    const env = await encryptPrivateContent({
      plaintext: JSON.stringify({ description: "Milestone #2" }),
      secret,
      senderAddress: SENDER,
      recipientAddress: RECIPIENT,
    });

    const token = encodePrivateInvoiceFragment({
      id: customId,
      creator: SENDER,
      recipient: RECIPIENT,
      payer: null,
      amountWei: parseEther("0.1").toString(),
      encryptedPayload: env.ciphertext,
      iv: env.iv,
      salt: env.salt,
      publicSummary: "Encrypted Private Invoice",
      createdAt: new Date().toISOString(),
    });

    const decoded = decodePrivateInvoiceFragment(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.id).toBe(customId);
    expect(decoded?.amountWei).toBe(parseEther("0.1").toString());

    const created = await createPrivateInvoice({
      id: customId,
      creatorAddress: SENDER,
      recipientAddress: RECIPIENT,
      payerAddress: null,
      amountWei: parseEther("0.1").toString(),
      encryptedPayload: env.ciphertext,
      iv: env.iv,
      salt: env.salt,
    });
    expect(created.id).toBe(customId);

    const paid = await recordPrivateInvoiceSettlement({
      id: customId,
      txHash: `0x${"71".repeat(32)}`,
      fromAddress: OTHER,
      toAddress: RECIPIENT,
      amountWei: parseEther("0.1").toString(),
      blockNumber: 241056,
    });
    expect(paid.status).toBe("paid");

    await expect(
      recordPrivateInvoiceSettlement({
        id: customId,
        txHash: `0x${"72".repeat(32)}`,
        fromAddress: OTHER,
        toAddress: RECIPIENT,
        amountWei: parseEther("0.1").toString(),
        blockNumber: 241057,
      })
    ).rejects.toThrow(DuplicatePaymentError);
  });
});
