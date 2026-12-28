"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  Send,
  Unlock,
} from "lucide-react";
import { isAddress, type Address } from "viem";
import {
  useAccount,
  useSendTransaction,
  useWaitForTransactionReceipt,
} from "wagmi";
import { getExplorerTxUrl, QMS_TESTNET } from "@/config/network";
import { formatQms, formatRelativeTime } from "@/lib/format";
import type { PrivateInvoiceRecord } from "@/lib/persistence";
import {
  decodePrivateInvoiceFragment,
  decryptPrivateContent,
  encodePrivateInvoiceFragment,
  encryptPrivateContent,
  generateShareSecret,
} from "@/lib/privacy-crypto";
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
import { EmptyState } from "@/components/dashboard/empty-state";
import { useToast } from "@/components/ui/toast";

interface PrivateInvoicesTabProps {
  selectedInvoiceId?: string;
}

const PRIVATE_INVOICE_CACHE_KEY = "qms_pulse_private_invoices_v1";

function readCachedInvoices(): Record<string, PrivateInvoiceRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PRIVATE_INVOICE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, PrivateInvoiceRecord>) : {};
  } catch {
    return {};
  }
}

function upsertCachedInvoice(inv: PrivateInvoiceRecord) {
  if (typeof window === "undefined") return;
  try {
    const map = readCachedInvoices();
    const existing = map[inv.id];
    // Never downgrade a paid invoice back to pending from stale state
    if (existing?.status === "paid" && inv.status !== "paid") {
      return;
    }
    map[inv.id] = inv;
    window.localStorage.setItem(PRIVATE_INVOICE_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function PrivateInvoicesTab({
  selectedInvoiceId,
}: PrivateInvoicesTabProps) {
  const { address, chainId, isConnected } = useAccount();
  const { pushToast } = useToast();

  const [recipient, setRecipient] = useState("");
  const [payer, setPayer] = useState("");
  const [amount, setAmount] = useState("");
  const [privateDetails, setPrivateDetails] = useState("");
  const [secret, setSecret] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastShareLink, setLastShareLink] = useState<string | null>(null);

  const [invoices, setInvoices] = useState<PrivateInvoiceRecord[]>([]);
  const [selectedInvoice, setSelectedInvoice] =
    useState<PrivateInvoiceRecord | null>(null);
  const [fragmentInvoice, setFragmentInvoice] =
    useState<PrivateInvoiceRecord | null>(null);
  const [decryptKeys, setDecryptKeys] = useState<Record<string, string>>({});
  const [decryptedPayloads, setDecryptedPayloads] = useState<
    Record<string, { description: string; createdAt?: string }>
  >({});
  const [decryptErrors, setDecryptErrors] = useState<Record<string, string>>(
    {}
  );

  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [settledFinality, setSettledFinality] = useState<
    Record<string, { finalityStatus: string; finalizedBlock: string | null }>
  >({});

  const {
    data: payTxHash,
    isPending: isSigningPay,
    sendTransaction,
    reset: resetPayTx,
  } = useSendTransaction();

  const { data: payReceipt, isLoading: isConfirmingPay } =
    useWaitForTransactionReceipt({
      hash: payTxHash,
      chainId: QMS_TESTNET.chainId,
      query: { enabled: Boolean(payTxHash) },
    });

  useEffect(() => {
    if (address && !recipient) setRecipient(address);
  }, [address, recipient]);

  const loadInvoices = useCallback(async () => {
    const cacheMap = readCachedInvoices();

    if (selectedInvoiceId) {
      let resolved: PrivateInvoiceRecord | null = null;
      const res = await fetch(
        `/api/invoices/${encodeURIComponent(selectedInvoiceId)}`,
        { cache: "no-store" }
      ).catch(() => null);
      if (res?.ok) {
        const json = (await res.json()) as { invoice?: PrivateInvoiceRecord };
        resolved = json.invoice ?? null;
      }

      const cachedSelected = cacheMap[selectedInvoiceId] ?? null;
      if (!resolved) {
        resolved = cachedSelected ?? fragmentInvoice;
      } else if (cachedSelected?.status === "paid" && resolved.status !== "paid") {
        resolved = cachedSelected;
      }
      if (resolved) {
        upsertCachedInvoice(resolved);
      }
      setSelectedInvoice(resolved);
    }

    if (address) {
      const addrLower = address.toLowerCase();
      let serverList: PrivateInvoiceRecord[] = [];
      const res = await fetch(
        `/api/invoices?address=${encodeURIComponent(address)}`,
        { cache: "no-store" }
      ).catch(() => null);
      if (res?.ok) {
        const json = (await res.json()) as {
          invoices?: PrivateInvoiceRecord[];
        };
        serverList = json.invoices ?? [];
      }

      const mergedById = new Map<string, PrivateInvoiceRecord>();
      for (const cached of Object.values(cacheMap)) {
        if (
          cached.creator_address === addrLower ||
          cached.recipient_address === addrLower ||
          cached.payer_address === addrLower ||
          cached.paid_by === addrLower
        ) {
          mergedById.set(cached.id, cached);
        }
      }
      for (const item of serverList) {
        const prev = mergedById.get(item.id);
        if (prev?.status === "paid" && item.status !== "paid") {
          continue;
        }
        mergedById.set(item.id, item);
        upsertCachedInvoice(item);
      }

      const merged = Array.from(mergedById.values()).sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      );
      setInvoices(merged);
    }
  }, [address, fragmentInvoice, selectedInvoiceId]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  // Read optional #inv=... & #key=... fragments strictly client-side (never transmitted to server)
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !selectedInvoiceId ||
      !window.location.hash
    ) {
      return;
    }
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const fragmentKey = hashParams.get("key");
    if (fragmentKey) {
      setDecryptKeys((prev) => ({ ...prev, [selectedInvoiceId]: fragmentKey }));
    }
    const invToken = hashParams.get("inv");
    if (invToken) {
      const parsedInv = decodePrivateInvoiceFragment(invToken);
      if (parsedInv && parsedInv.id === selectedInvoiceId) {
        const cacheMap = readCachedInvoices();
        const cached = cacheMap[parsedInv.id];
        const hydrated: PrivateInvoiceRecord =
          cached?.status === "paid"
            ? cached
            : {
                id: parsedInv.id,
                creator_address: parsedInv.creator.toLowerCase(),
                recipient_address: parsedInv.recipient.toLowerCase(),
                payer_address: parsedInv.payer?.toLowerCase() ?? null,
                amount_wei: parsedInv.amountWei,
                encrypted_payload: parsedInv.encryptedPayload,
                iv: parsedInv.iv,
                salt: parsedInv.salt,
                public_summary: parsedInv.publicSummary || "Encrypted Private Invoice",
                status: "pending",
                tx_hash: null,
                paid_by: null,
                block_number: null,
                created_at: parsedInv.createdAt,
                settled_at: null,
              };
        setFragmentInvoice(hydrated);
        setSelectedInvoice((prev) =>
          prev?.status === "paid" ? prev : hydrated
        );
      }
    }
  }, [selectedInvoiceId]);

  // Verify invoice payment receipt on-chain once tx confirms
  useEffect(() => {
    if (!payTxHash || !payReceipt || !payingInvoiceId) return;
    let active = true;

    async function verifySettlement() {
      try {
        const target =
          (selectedInvoice?.id === payingInvoiceId ? selectedInvoice : null) ??
          invoices.find((i) => i.id === payingInvoiceId) ??
          (fragmentInvoice?.id === payingInvoiceId ? fragmentInvoice : null);

        const res = await fetch(
          `/api/invoices/${encodeURIComponent(payingInvoiceId!)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              txHash: payTxHash,
              invoiceSnapshot: target
                ? {
                    creatorAddress: target.creator_address,
                    recipientAddress: target.recipient_address,
                    payerAddress: target.payer_address,
                    amountWei: target.amount_wei,
                    encryptedPayload: target.encrypted_payload,
                    iv: target.iv,
                    salt: target.salt,
                    publicSummary: target.public_summary,
                  }
                : undefined,
            }),
          }
        );
        const json = (await res.json()) as {
          error?: string;
          invoice?: PrivateInvoiceRecord;
          finalityStatus?: string;
          finalizedBlockNumber?: string | null;
        };
        if (!res.ok) {
          throw new Error(json.error || "Invoice settlement verification failed.");
        }
        if (active) {
          if (json.invoice) {
            upsertCachedInvoice(json.invoice);
            if (selectedInvoice?.id === json.invoice.id) {
              setSelectedInvoice(json.invoice);
            }
          }
          setSettledFinality((prev) => ({
            ...prev,
            [payingInvoiceId!]: {
              finalityStatus: json.finalityStatus ?? "confirming",
              finalizedBlock: json.finalizedBlockNumber ?? null,
            },
          }));
          setPayingInvoiceId(null);
          resetPayTx();
          pushToast({
            title: "Private invoice paid",
            description: "On-chain payment verified and invoice marked paid.",
            variant: "success",
          });
          await loadInvoices();
        }
      } catch (err) {
        if (active) {
          pushToast({
            title: "Verification failed",
            description:
              err instanceof Error
                ? err.message
                : "Could not verify invoice settlement.",
            variant: "error",
          });
          setPayingInvoiceId(null);
        }
      }
    }

    void verifySettlement();
    return () => {
      active = false;
    };
  }, [
    payTxHash,
    payReceipt,
    payingInvoiceId,
    selectedInvoice,
    invoices,
    fragmentInvoice,
    loadInvoices,
    pushToast,
    resetPayTx,
  ]);

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setLastShareLink(null);

    if (!isConnected || !address) {
      setFormError("Connect your wallet to create a private invoice.");
      return;
    }
    if (!isAddress(recipient.trim())) {
      setFormError("Enter a valid recipient wallet address.");
      return;
    }
    if (payer.trim() && !isAddress(payer.trim())) {
      setFormError("Intended payer address must be a valid EVM address.");
      return;
    }
    try {
      parseQmsAmountWei(amount);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Invalid QMS amount.");
      return;
    }

    const activeSecret = secret.trim() || generateShareSecret();
    if (!secret.trim()) setSecret(activeSecret);

    setCreating(true);
    try {
      const envelope = await encryptPrivateContent({
        plaintext: JSON.stringify({
          description: privateDetails.trim(),
          createdAt: new Date().toISOString(),
        }),
        secret: activeSecret,
        senderAddress: address,
        recipientAddress: recipient.trim(),
      });

      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorAddress: address,
          recipientAddress: recipient.trim(),
          payerAddress: payer.trim() || null,
          amount: amount.trim(),
          encryptedPayload: envelope.ciphertext,
          iv: envelope.iv,
          salt: envelope.salt,
          publicSummary: "Encrypted Private Invoice",
        }),
      });
      const json = (await res.json()) as {
        invoice?: PrivateInvoiceRecord;
        error?: string;
      };
      if (!res.ok || !json.invoice) {
        throw new Error(json.error || "Could not create private invoice.");
      }

      upsertCachedInvoice(json.invoice);
      const invToken = encodePrivateInvoiceFragment({
        id: json.invoice.id,
        creator: json.invoice.creator_address,
        recipient: json.invoice.recipient_address,
        payer: json.invoice.payer_address,
        amountWei: json.invoice.amount_wei,
        encryptedPayload: json.invoice.encrypted_payload,
        iv: json.invoice.iv,
        salt: json.invoice.salt,
        publicSummary: json.invoice.public_summary,
        createdAt: json.invoice.created_at,
      });

      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const shareUrl = `${origin}/pay?tab=invoices&invoice=${json.invoice.id}#inv=${invToken}&key=${encodeURIComponent(activeSecret)}`;
      setLastShareLink(shareUrl);
      setPrivateDetails("");
      setAmount("");

      pushToast({
        title: "Private invoice created",
        description: "Share the encrypted link with your intended recipient/payer.",
        variant: "success",
      });
      await loadInvoices();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to create invoice.";
      setFormError(msg);
      pushToast({ title: "Invoice error", description: msg, variant: "error" });
    } finally {
      setCreating(false);
    }
  }

  async function handleDecryptInvoice(invoice: PrivateInvoiceRecord) {
    const keyInput = decryptKeys[invoice.id] ?? "";
    setDecryptErrors((prev) => ({ ...prev, [invoice.id]: "" }));
    try {
      const plain = await decryptPrivateContent({
        ciphertext: invoice.encrypted_payload,
        iv: invoice.iv,
        salt: invoice.salt,
        secret: keyInput,
        senderAddress: invoice.creator_address,
        recipientAddress: invoice.recipient_address,
      });
      const parsed = JSON.parse(plain) as {
        description: string;
        createdAt?: string;
      };
      setDecryptedPayloads((prev) => ({ ...prev, [invoice.id]: parsed }));
    } catch (err) {
      setDecryptErrors((prev) => ({
        ...prev,
        [invoice.id]:
          err instanceof Error ? err.message : "Could not decrypt invoice.",
      }));
    }
  }

  function handlePayInvoice(invoice: PrivateInvoiceRecord) {
    if (!isConnected || !address) {
      pushToast({
        title: "Wallet required",
        description: "Connect your wallet to pay this invoice.",
        variant: "error",
      });
      return;
    }
    if (chainId !== QMS_TESTNET.chainId) {
      pushToast({
        title: "Wrong network",
        description: `Switch to ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}) first.`,
        variant: "error",
      });
      return;
    }
    if (
      invoice.payer_address &&
      invoice.payer_address.toLowerCase() !== address.toLowerCase()
    ) {
      pushToast({
        title: "Unauthorized payer wallet",
        description: `This invoice is restricted to payer ${truncateHex(invoice.payer_address)}.`,
        variant: "error",
      });
      return;
    }
    setPayingInvoiceId(invoice.id);
    sendTransaction({
      to: invoice.recipient_address as Address,
      value: BigInt(invoice.amount_wei),
      chainId: QMS_TESTNET.chainId,
    });
  }

  const displayList = selectedInvoice
    ? [
        selectedInvoice,
        ...invoices.filter((i) => i.id !== selectedInvoice.id),
      ]
    : invoices;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#6D5DF6]" aria-hidden="true" />
            <span>Create Private Invoice</span>
          </CardTitle>
          <CardDescription>
            Invoice descriptions are encrypted client-side with AES-256-GCM.
            Sharing uses a private link whose decryption secret stays in the URL
            fragment (#key=...) and never reaches the server.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <form onSubmit={handleCreateInvoice} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="inv-recipient"
                  className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                >
                  Recipient Address (Receives QMS)
                </label>
                <Input
                  id="inv-recipient"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="0x..."
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inv-payer"
                  className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                >
                  Intended Payer Address (optional restriction)
                </label>
                <Input
                  id="inv-payer"
                  value={payer}
                  onChange={(e) => setPayer(e.target.value)}
                  placeholder="0x... (leave blank for any authorized key holder)"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="inv-amount"
                  className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                >
                  Invoice Amount (QMS)
                </label>
                <Input
                  id="inv-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 2.5"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="inv-secret"
                    className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                  >
                    Encryption Secret
                  </label>
                  <button
                    type="button"
                    onClick={() => setSecret(generateShareSecret())}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                  >
                    <KeyRound className="h-3 w-3" aria-hidden="true" />
                    <span>Auto-Generate</span>
                  </button>
                </div>
                <Input
                  id="inv-secret"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder="Auto-generated if left blank"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-details"
                className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]"
              >
                Private Description / Line Items (Encrypted Client-Side)
              </label>
              <Input
                id="inv-details"
                maxLength={500}
                value={privateDetails}
                onChange={(e) => setPrivateDetails(e.target.value)}
                placeholder="e.g. QMS infrastructure audit milestone #2"
                className="text-xs"
              />
            </div>

            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/35 dark:bg-red-950/30 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            ) : null}

            <Button type="submit" disabled={creating || !isConnected}>
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>
                {creating ? "Creating Encrypted Invoice…" : "Create Private Invoice"}
              </span>
            </Button>
          </form>

          {lastShareLink ? (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs dark:border-emerald-500/35 dark:bg-emerald-950/30">
              <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                Private Invoice Ready — Share Securely
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                The `#inv=` + `#key=` fragment carries the encrypted invoice and
                decryption key client-side and is never sent to the server.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  readOnly
                  value={lastShareLink}
                  className="flex-1 font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await navigator.clipboard.writeText(lastShareLink);
                    pushToast({
                      title: "Private invoice link copied",
                      variant: "info",
                    });
                  }}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Link</span>
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Your Private Invoices</CardTitle>
          <CardDescription>
            Decrypt private invoice terms with your secret key and pay directly
            on-chain.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {displayList.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" aria-hidden="true" />}
              title="No private invoices yet"
              description="Create an encrypted invoice above or open a shared private invoice link."
            />
          ) : (
            <div className="space-y-3">
              {displayList.map((inv) => {
                const decrypted = decryptedPayloads[inv.id];
                const errText = decryptErrors[inv.id];
                const finalityInfo = settledFinality[inv.id];
                const isPayingThis = payingInvoiceId === inv.id;

                return (
                  <div
                    key={inv.id}
                    className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-4 text-xs dark:border-[#283963] dark:bg-[#10182C]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                          {formatQms(inv.amount_wei, 4)} QMS
                        </span>
                        <Badge
                          variant={inv.status === "paid" ? "success" : "warning"}
                          className="text-[10px]"
                        >
                          {inv.status}
                        </Badge>
                        {finalityInfo ? (
                          <Badge variant="cyan" className="text-[10px]">
                            {finalityInfo.finalityStatus}
                          </Badge>
                        ) : null}
                      </div>
                      <span className="text-slate-500 dark:text-slate-400">
                        {formatRelativeTime(inv.created_at)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <span>Recipient: {truncateHex(inv.recipient_address)}</span>
                      {inv.payer_address ? (
                        <span>Payer: {truncateHex(inv.payer_address)}</span>
                      ) : null}
                    </div>

                    {decrypted ? (
                      <div className="rounded-lg border border-blue-200 bg-white p-3 dark:border-[#2C4478] dark:bg-[#131C33]">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0D58F2] dark:text-[#67E8F9]">
                          Decrypted Invoice Details
                        </p>
                        <p className="mt-1 text-xs text-[#0F172A] dark:text-[#F1F5FC]">
                          {decrypted.description}
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          type="password"
                          value={decryptKeys[inv.id] ?? ""}
                          onChange={(e) =>
                            setDecryptKeys((prev) => ({
                              ...prev,
                              [inv.id]: e.target.value,
                            }))
                          }
                          placeholder="Enter invoice decryption key…"
                          className="h-8 flex-1 font-mono text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleDecryptInvoice(inv)}
                        >
                          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Decrypt</span>
                        </Button>
                      </div>
                    )}

                    {errText ? (
                      <p className="text-[11px] text-red-600 dark:text-red-400">{errText}</p>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-[#24345C]">
                      {inv.tx_hash ? (
                        <a
                          href={getExplorerTxUrl(inv.tx_hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Paid Tx {truncateHex(inv.tx_hash, 8, 6)}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          Awaiting verified on-chain payment
                        </span>
                      )}

                      {inv.status !== "paid" ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            isSigningPay || (isConfirmingPay && isPayingThis)
                          }
                          onClick={() => handlePayInvoice(inv)}
                        >
                          {isPayingThis && (isSigningPay || isConfirmingPay) ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Processing…</span>
                            </>
                          ) : (
                            <>
                              <Send className="h-3.5 w-3.5" />
                              <span>Pay Invoice</span>
                            </>
                          )}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
