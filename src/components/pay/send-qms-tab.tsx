"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
} from "lucide-react";
import { isAddress, parseEther, type Address } from "viem";
import {
  useAccount,
  useBalance,
  useEstimateGas,
  useGasPrice,
  useSendTransaction,
  useWaitForTransactionReceipt,
} from "wagmi";
import { getExplorerTxUrl, QMS_TESTNET } from "@/config/network";
import { formatQms } from "@/lib/format";
import { encryptPrivateContent, generateShareSecret } from "@/lib/privacy-crypto";
import { parseQmsAmountWei } from "@/lib/validation";
import { truncateHex } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

interface SendQmsTabProps {
  initialTo?: string;
  initialAmount?: string;
  initialNote?: string;
}

export function SendQmsTab({
  initialTo = "",
  initialAmount = "",
  initialNote = "",
}: SendQmsTabProps) {
  const { address, chainId, isConnected } = useAccount();
  const { pushToast } = useToast();
  const { data: balance, refetch: refetchBalance } = useBalance({
    address,
    chainId: QMS_TESTNET.chainId,
    query: { enabled: Boolean(address && chainId === QMS_TESTNET.chainId) },
  });
  const { data: gasPrice } = useGasPrice({ chainId: QMS_TESTNET.chainId });

  const [recipient, setRecipient] = useState(initialTo);
  const [amount, setAmount] = useState(initialAmount);
  const [note, setNote] = useState(initialNote);

  // Optional client-side encrypted memo attached off-chain to txHash
  const [attachEncryptedMemo, setAttachEncryptedMemo] = useState(false);
  const [memoPlaintext, setMemoPlaintext] = useState("");
  const [memoSecret, setMemoSecret] = useState("");

  const [showPreview, setShowPreview] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [verifiedRecord, setVerifiedRecord] = useState<{
    txHash: string;
    blockNumber: number | null;
    confirmations: number;
    finalityStatus: "finalized" | "confirming" | "pending" | "reverted";
    finalizedBlockNumber: string | null;
    memoSaved: boolean;
  } | null>(null);

  useEffect(() => {
    if (initialTo) setRecipient(initialTo);
    if (initialAmount) setAmount(initialAmount);
    if (initialNote) setNote(initialNote);
  }, [initialTo, initialAmount, initialNote]);

  const parsedRecipient = isAddress(recipient.trim())
    ? (recipient.trim() as Address)
    : undefined;

  let parsedValueWei: bigint | undefined;
  let amountValidationError: string | null = null;
  if (amount.trim()) {
    try {
      parsedValueWei = parseQmsAmountWei(amount);
    } catch (err) {
      amountValidationError =
        err instanceof Error ? err.message : "Invalid amount.";
    }
  }

  const { data: estimatedGas } = useEstimateGas({
    to: parsedRecipient,
    value: parsedValueWei,
    account: address,
    chainId: QMS_TESTNET.chainId,
    query: {
      enabled: Boolean(
        isConnected &&
          chainId === QMS_TESTNET.chainId &&
          parsedRecipient &&
          parsedValueWei &&
          parsedValueWei > 0n
      ),
    },
  });

  const estimatedFeeWei =
    estimatedGas && gasPrice ? estimatedGas * gasPrice : 21_000n * (gasPrice ?? 0n);

  const {
    data: txHash,
    isPending: isAwaitingWallet,
    error: sendError,
    sendTransaction,
    reset: resetSend,
  } = useSendTransaction();

  const {
    data: receipt,
    isLoading: isConfirming,
    isSuccess: isConfirmed,
    isError: isReceiptError,
    error: receiptError,
  } = useWaitForTransactionReceipt({
    hash: txHash,
    chainId: QMS_TESTNET.chainId,
    query: { enabled: Boolean(txHash) },
  });

  useEffect(() => {
    if (!txHash || !isConfirmed || !receipt) return;
    let active = true;

    async function persistVerifiedTx() {
      let memoSaved = false;

      if (
        attachEncryptedMemo &&
        memoPlaintext.trim() &&
        memoSecret.trim().length >= 6 &&
        address &&
        parsedRecipient
      ) {
        try {
          const envelope = await encryptPrivateContent({
            plaintext: memoPlaintext,
            secret: memoSecret,
            senderAddress: address,
            recipientAddress: parsedRecipient,
          });
          const memoRes = await fetch("/api/memos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              senderAddress: address,
              recipientAddress: parsedRecipient,
              txHash,
              ...envelope,
            }),
          });
          memoSaved = memoRes.ok;
        } catch {
          memoSaved = false;
        }
      }

      try {
        const res = await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            txHash,
            category: "send",
            note: note.trim() || undefined,
          }),
        });
        const json = (await res.json()) as {
          onChain?: {
            confirmations?: number;
            finalityStatus?: "finalized" | "confirming" | "pending" | "reverted";
            finalizedBlockNumber?: string | null;
          };
        };
        if (res.ok && active) {
          setVerifiedRecord({
            txHash: txHash!,
            blockNumber: Number(receipt!.blockNumber),
            confirmations: json.onChain?.confirmations ?? 1,
            finalityStatus: json.onChain?.finalityStatus ?? "confirming",
            finalizedBlockNumber: json.onChain?.finalizedBlockNumber ?? null,
            memoSaved,
          });
          void refetchBalance();
          pushToast({
            title: "QMS transfer confirmed",
            description: `Verified in block #${Number(receipt!.blockNumber).toLocaleString("en-US")}.`,
            variant: "success",
          });
        }
      } catch {
        // Non-blocking; tx itself is confirmed on-chain
      }
    }

    void persistVerifiedTx();
    return () => {
      active = false;
    };
  }, [
    txHash,
    isConfirmed,
    receipt,
    note,
    attachEncryptedMemo,
    memoPlaintext,
    memoSecret,
    address,
    parsedRecipient,
    refetchBalance,
    pushToast,
  ]);

  function validateBeforePreview(): boolean {
    setFormError(null);
    if (!isConnected || !address) {
      setFormError("Connect your MetaMask or Rabby wallet first.");
      return false;
    }
    if (chainId !== QMS_TESTNET.chainId) {
      setFormError(
        `Switch your wallet network to ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}) before sending.`
      );
      return false;
    }
    if (!isAddress(recipient.trim())) {
      setFormError("Enter a valid recipient EVM address (0x…).");
      return false;
    }
    let wei: bigint;
    try {
      wei = parseQmsAmountWei(amount);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Invalid amount.");
      return false;
    }
    if (balance && wei + estimatedFeeWei > balance.value) {
      setFormError(
        "Insufficient QMS balance to cover amount plus estimated network gas fee."
      );
      return false;
    }
    if (attachEncryptedMemo) {
      if (!memoPlaintext.trim()) {
        setFormError("Enter an encrypted memo message or turn off Encrypted Memo.");
        return false;
      }
      if (memoSecret.trim().length < 6) {
        setFormError("Memo encryption passphrase must be at least 6 characters.");
        return false;
      }
    }
    return true;
  }

  function handlePreview(e: React.FormEvent) {
    e.preventDefault();
    resetSend();
    setVerifiedRecord(null);
    if (validateBeforePreview()) {
      setShowPreview(true);
    }
  }

  function handleConfirmSend() {
    if (!validateBeforePreview() || !parsedRecipient || !parsedValueWei) return;
    // Public on-chain calldata intentionally remains empty; encrypted memo stays strictly off-chain
    sendTransaction({
      to: parsedRecipient,
      value: parsedValueWei,
      chainId: QMS_TESTNET.chainId,
    });
  }

  function handleSetMax() {
    if (!balance) return;
    const spendable =
      balance.value > estimatedFeeWei ? balance.value - estimatedFeeWei : 0n;
    if (spendable <= 0n) {
      setAmount("0");
      return;
    }
    const whole = spendable / 10n ** 18n;
    const frac = (spendable % 10n ** 18n) / 10n ** 12n;
    setAmount(
      frac > 0n
        ? `${whole}.${frac.toString().padStart(6, "0").replace(/0+$/, "")}`
        : whole.toString()
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Send QMS</CardTitle>
            <CardDescription>
              Direct native {QMS_TESTNET.nativeCurrency.symbol} transfer on{" "}
              {QMS_TESTNET.name} (Chain ID {QMS_TESTNET.chainId}).
            </CardDescription>
          </div>
          {balance && chainId === QMS_TESTNET.chainId ? (
            <Badge variant="secondary" className="font-mono text-xs">
              Available: {formatQms(balance.value, 4)} QMS
            </Badge>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <form onSubmit={handlePreview} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="send-recipient"
              className="text-xs font-medium text-[#0F172A]"
            >
              Recipient Address
            </label>
            <Input
              id="send-recipient"
              value={recipient}
              onChange={(e) => {
                setRecipient(e.target.value);
                setShowPreview(false);
              }}
              placeholder="0x..."
              className="font-mono text-xs"
            />
            {recipient.trim() && !isAddress(recipient.trim()) ? (
              <p className="text-xs text-red-600">
                Enter a valid 42-character EVM address.
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="send-amount"
                className="text-xs font-medium text-[#0F172A]"
              >
                Amount (QMS)
              </label>
              {balance && chainId === QMS_TESTNET.chainId ? (
                <button
                  type="button"
                  onClick={handleSetMax}
                  className="font-mono text-[11px] font-medium text-[#0D58F2] hover:underline"
                >
                  Use Max
                </button>
              ) : null}
            </div>
            <Input
              id="send-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setShowPreview(false);
              }}
              placeholder="0.00"
              className="font-mono text-sm"
            />
            {amountValidationError ? (
              <p className="text-xs text-red-600">{amountValidationError}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="send-note"
              className="text-xs font-medium text-[#0F172A]"
            >
              Local Activity Label (optional)
            </label>
            <Input
              id="send-note"
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Validator RPC reimbursement"
              className="text-xs"
            />
          </div>

          {/* Optional Off-Chain AES-256-GCM Encrypted Memo */}
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#0D58F2]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Attach Encrypted Payment Memo
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Encrypted locally with AES-256-GCM. Never stored on-chain.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={attachEncryptedMemo}
                onChange={(e) => setAttachEncryptedMemo(e.target.checked)}
                aria-label="Attach Encrypted Payment Memo"
                className="h-4 w-4 accent-[#0D58F2]"
              />
            </div>

            {attachEncryptedMemo ? (
              <div className="mt-3 space-y-3 border-t border-slate-200 pt-3">
                <div className="space-y-1">
                  <label
                    htmlFor="send-encrypted-memo"
                    className="text-xs font-medium text-[#0F172A]"
                  >
                    Private Memo Message
                  </label>
                  <Input
                    id="send-encrypted-memo"
                    maxLength={500}
                    value={memoPlaintext}
                    onChange={(e) => setMemoPlaintext(e.target.value)}
                    placeholder="Confidential payment note for recipient only…"
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="send-memo-secret"
                      className="text-xs font-medium text-[#0F172A]"
                    >
                      Shared Decryption Passphrase
                    </label>
                    <button
                      type="button"
                      onClick={() => setMemoSecret(generateShareSecret())}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D58F2] hover:underline"
                    >
                      <KeyRound className="h-3 w-3" aria-hidden="true" />
                      <span>Generate Key</span>
                    </button>
                  </div>
                  <Input
                    id="send-memo-secret"
                    value={memoSecret}
                    onChange={(e) => setMemoSecret(e.target.value)}
                    placeholder="Share privately with recipient (min 6 chars)"
                    className="font-mono text-xs"
                  />
                </div>
              </div>
            ) : null}
          </div>

          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          {!showPreview ? (
            <Button type="submit" className="w-full sm:w-auto">
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Review Transfer</span>
            </Button>
          ) : null}
        </form>

        {showPreview && parsedRecipient && parsedValueWei ? (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-[#F8FAFF] p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-[#0F172A]">
                Transaction Preview
              </h4>
              <Badge variant="cyan" className="font-mono text-[11px]">
                Chain {QMS_TESTNET.chainId}
              </Badge>
            </div>

            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">From</dt>
                <dd className="font-mono text-[#0F172A]">
                  {address ? truncateHex(address) : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">To</dt>
                <dd className="font-mono text-[#0F172A]">
                  {truncateHex(parsedRecipient)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Amount</dt>
                <dd className="font-mono font-semibold text-[#0F172A]">
                  {formatQms(parseEther(amount.trim()), 6)} QMS
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Estimated Network Fee</dt>
                <dd className="font-mono text-slate-600">
                  ~{formatQms(estimatedFeeWei, 8)} QMS
                </dd>
              </div>
              {attachEncryptedMemo ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Privacy Memo</dt>
                  <dd className="font-mono text-[#0D58F2]">
                    Off-chain AES-256-GCM
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={handleConfirmSend}
                disabled={isAwaitingWallet || isConfirming || isConfirmed}
              >
                {isAwaitingWallet ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Confirm in Wallet…</span>
                  </>
                ) : isConfirming ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Confirming On-Chain…</span>
                  </>
                ) : isConfirmed ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Confirmed</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Confirm &amp; Send QMS</span>
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => setShowPreview(false)}
                disabled={isAwaitingWallet || isConfirming}
              >
                Edit
              </Button>
            </div>
          </div>
        ) : null}

        {sendError || isReceiptError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {sendError?.message ??
                receiptError?.message ??
                "Transaction failed or was rejected."}
            </span>
          </div>
        ) : null}

        {txHash ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[#0F172A]">
                Transaction Status &amp; Finality
              </span>
              <div className="flex items-center gap-2">
                {isConfirmed ? (
                  <Badge variant="success">Confirmed</Badge>
                ) : isConfirming ? (
                  <Badge variant="warning">Pending</Badge>
                ) : (
                  <Badge variant="cyan">Submitted</Badge>
                )}
                {verifiedRecord ? (
                  <Badge
                    variant={
                      verifiedRecord.finalityStatus === "finalized"
                        ? "success"
                        : "cyan"
                    }
                  >
                    {verifiedRecord.finalityStatus === "finalized"
                      ? "Finalized on QMS"
                      : "Confirming Finality"}
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-slate-600">
                Hash: {truncateHex(txHash, 10, 8)}
              </span>
              <a
                href={getExplorerTxUrl(txHash)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#0D58F2] hover:underline"
              >
                <span>View on QMS Scan</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {verifiedRecord ? (
              <div className="space-y-1 border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                <div className="flex items-center gap-1.5 text-[#0F172A]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0D58F2]" />
                  <span>
                    Block #{verifiedRecord.blockNumber?.toLocaleString("en-US")}{" "}
                    · {verifiedRecord.confirmations} confirmation(s)
                    {verifiedRecord.finalizedBlockNumber
                      ? ` · Finalized head #${Number(
                          verifiedRecord.finalizedBlockNumber
                        ).toLocaleString("en-US")}`
                      : ""}
                  </span>
                </div>
                {verifiedRecord.memoSaved ? (
                  <p className="font-medium text-emerald-700">
                    Encrypted memo saved off-chain for recipient decryption.
                  </p>
                ) : null}
                <p>
                  Note: Finality status reflects QMS Testnet RPC block
                  inclusion; standard EVM wallet signatures use ECDSA and are
                  not labeled as quantum-proof verification.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
