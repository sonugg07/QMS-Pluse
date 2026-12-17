"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Send,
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
  const [showPreview, setShowPreview] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [verifiedRecord, setVerifiedRecord] = useState<{
    txHash: string;
    blockNumber: number | null;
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
        if (res.ok && active) {
          setVerifiedRecord({
            txHash: txHash!,
            blockNumber: Number(receipt!.blockNumber),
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
  }, [txHash, isConfirmed, receipt, note, refetchBalance, pushToast]);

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
    // Format cleanly up to 6 decimals to avoid dust/gas overrun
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
              className="text-xs font-medium text-foreground"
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
              <p className="text-xs text-red-300">
                Enter a valid 42-character EVM address.
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="send-amount"
                className="text-xs font-medium text-foreground"
              >
                Amount (QMS)
              </label>
              {balance && chainId === QMS_TESTNET.chainId ? (
                <button
                  type="button"
                  onClick={handleSetMax}
                  className="font-mono text-[11px] text-accent hover:underline"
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
              <p className="text-xs text-red-300">{amountValidationError}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="send-note"
              className="text-xs font-medium text-foreground"
            >
              Reference Note (optional, stored off-chain with verified tx)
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

          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-red-300"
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
          <div className="space-y-4 rounded-lg border border-border bg-background/70 p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-foreground">
                Transaction Preview
              </h4>
              <Badge variant="cyan" className="font-mono text-[11px]">
                Chain {QMS_TESTNET.chainId}
              </Badge>
            </div>

            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">From</dt>
                <dd className="font-mono text-foreground">
                  {address ? truncateHex(address) : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">To</dt>
                <dd className="font-mono text-foreground">
                  {truncateHex(parsedRecipient)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Amount</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {formatQms(parseEther(amount.trim()), 6)} QMS
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Estimated Network Fee</dt>
                <dd className="font-mono text-muted-foreground">
                  ~{formatQms(estimatedFeeWei, 8)} QMS
                </dd>
              </div>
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
            className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-red-300"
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
          <div className="rounded-lg border border-border bg-background/80 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isConfirmed ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin text-accent" />
                )}
                <span className="font-medium text-foreground">
                  {isConfirmed
                    ? `Confirmed on ${QMS_TESTNET.name}${
                        verifiedRecord?.blockNumber
                          ? ` (Block #${verifiedRecord.blockNumber.toLocaleString("en-US")})`
                          : ""
                      }`
                    : "Pending on-chain confirmation…"}
                </span>
              </div>

              <a
                href={getExplorerTxUrl(txHash)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-accent hover:underline"
              >
                <span>{truncateHex(txHash, 10, 8)}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
