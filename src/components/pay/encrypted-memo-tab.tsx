"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  KeyRound,
  Lock,
  Shield,
  Unlock,
} from "lucide-react";
import { isAddress } from "viem";
import { useAccount } from "wagmi";
import { getExplorerTxUrl } from "@/config/network";
import { formatRelativeTime } from "@/lib/format";
import type { EncryptedMemoRecord } from "@/lib/persistence";
import {
  decryptPrivateContent,
  encryptPrivateContent,
  generateShareSecret,
} from "@/lib/privacy-crypto";
import { isValidTxHash } from "@/lib/validation";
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

export function EncryptedMemoTab() {
  const { address, isConnected } = useAccount();
  const { pushToast } = useToast();

  const [recipient, setRecipient] = useState("");
  const [txHash, setTxHash] = useState("");
  const [plaintext, setPlaintext] = useState("");
  const [secret, setSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [memos, setMemos] = useState<EncryptedMemoRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [decryptKeys, setDecryptKeys] = useState<Record<string, string>>({});
  const [decryptedMessages, setDecryptedMessages] = useState<
    Record<string, string>
  >({});
  const [decryptErrors, setDecryptErrors] = useState<Record<string, string>>(
    {}
  );

  const loadMemos = useCallback(async () => {
    if (!address) {
      setMemos([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/memos?address=${encodeURIComponent(address)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as { memos?: EncryptedMemoRecord[] };
        setMemos(json.memos ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void loadMemos();
  }, [loadMemos]);

  async function handleStoreEncryptedMemo(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!isConnected || !address) {
      setFormError("Connect your wallet first.");
      return;
    }
    if (!isAddress(recipient.trim())) {
      setFormError("Enter a valid recipient EVM address.");
      return;
    }
    if (txHash.trim() && !isValidTxHash(txHash.trim())) {
      setFormError("Linked transaction hash must be a valid 66-character 0x hash.");
      return;
    }

    setSaving(true);
    try {
      const envelope = await encryptPrivateContent({
        plaintext,
        secret,
        senderAddress: address,
        recipientAddress: recipient.trim(),
      });

      const res = await fetch("/api/memos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderAddress: address,
          recipientAddress: recipient.trim(),
          txHash: txHash.trim() || undefined,
          ...envelope,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to save encrypted memo.");
      }

      setPlaintext("");
      setTxHash("");
      pushToast({
        title: "Encrypted memo saved",
        description: "Ciphertext stored off-chain. Share the passphrase privately with the recipient.",
        variant: "success",
      });
      await loadMemos();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Encryption failed.";
      setFormError(msg);
      pushToast({ title: "Memo failed", description: msg, variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function handleDecryptMemo(memo: EncryptedMemoRecord) {
    const keyInput = decryptKeys[memo.id] ?? "";
    setDecryptErrors((prev) => ({ ...prev, [memo.id]: "" }));
    try {
      const message = await decryptPrivateContent({
        ciphertext: memo.ciphertext,
        iv: memo.iv,
        salt: memo.salt,
        secret: keyInput,
        senderAddress: memo.sender_address,
        recipientAddress: memo.recipient_address,
      });
      setDecryptedMessages((prev) => ({ ...prev, [memo.id]: message }));
    } catch (err) {
      setDecryptErrors((prev) => ({
        ...prev,
        [memo.id]:
          err instanceof Error ? err.message : "Unable to decrypt memo.",
      }));
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#36C5D9]" aria-hidden="true" />
            <span>Encrypted Payment Memo</span>
          </CardTitle>
          <CardDescription>
            Attach confidential notes encrypted client-side with Web Crypto
            AES-256-GCM (PBKDF2-SHA256). Sensitive content is never written to
            public on-chain transaction data.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#36C5D9]/25 bg-[#36C5D9]/10 p-3.5 text-xs text-[#CBD5E1]">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#36C5D9]" />
            <div>
              <p className="font-semibold text-[#F1F5FC]">
                Encryption &amp; Key Management
              </p>
              <p className="mt-1 text-[#94A3B8]">
                Only AES-GCM ciphertext, random IV, and salt are stored off-chain.
                Your decryption passphrase is bound to the sender and recipient
                addresses in your browser and is never sent to our servers.
              </p>
            </div>
          </div>

          <form onSubmit={handleStoreEncryptedMemo} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="memo-recipient"
                  className="text-xs font-medium text-[#F1F5FC]"
                >
                  Authorized Recipient Address
                </label>
                <Input
                  id="memo-recipient"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="0x..."
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="memo-txhash"
                  className="text-xs font-medium text-[#F1F5FC]"
                >
                  Linked Tx Hash (optional)
                </label>
                <Input
                  id="memo-txhash"
                  value={txHash}
                  onChange={(e) => setTxHash(e.target.value)}
                  placeholder="0x..."
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="memo-plaintext"
                className="text-xs font-medium text-[#F1F5FC]"
              >
                Memo Message (Encrypted Locally)
              </label>
              <Input
                id="memo-plaintext"
                maxLength={500}
                value={plaintext}
                onChange={(e) => setPlaintext(e.target.value)}
                placeholder="Private reference or payment details…"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="memo-passphrase"
                  className="text-xs font-medium text-[#F1F5FC]"
                >
                  Shared Secret Passphrase
                </label>
                <button
                  type="button"
                  onClick={() => setSecret(generateShareSecret())}
                  className="inline-flex items-center gap-1 text-[11px] text-[#36C5D9] hover:underline"
                >
                  <KeyRound className="h-3 w-3" aria-hidden="true" />
                  <span>Generate Secret</span>
                </button>
              </div>
              <Input
                id="memo-passphrase"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="Minimum 6 characters; share out-of-band with recipient"
                className="font-mono text-xs"
              />
            </div>

            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            ) : null}

            <Button type="submit" disabled={saving || !isConnected}>
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? "Encrypting & Saving…" : "Encrypt & Store Memo"}</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Your Encrypted Memos</CardTitle>
          <CardDescription>
            Memos where your connected wallet is the authorized sender or
            recipient.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!isConnected || !address ? (
            <EmptyState
              icon={<Unlock className="h-5 w-5" aria-hidden="true" />}
              title="Connect wallet to access encrypted memos"
              description="Only the authorized sender and recipient can decrypt stored ciphertext in the browser."
            />
          ) : loading ? (
            <p className="py-4 text-xs text-[#94A3B8]">Loading memos…</p>
          ) : memos.length === 0 ? (
            <p className="py-4 text-xs text-[#94A3B8]">
              No encrypted memos found for {truncateHex(address)}.
            </p>
          ) : (
            <div className="space-y-3">
              {memos.map((memo) => {
                const decrypted = decryptedMessages[memo.id];
                const errText = decryptErrors[memo.id];
                return (
                  <div
                    key={memo.id}
                    className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#090E1B]/70 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="cyan" className="text-[10px]">
                          {memo.algorithm}
                        </Badge>
                        <span className="font-mono text-[#CBD5E1]">
                          {truncateHex(memo.sender_address)} →{" "}
                          {truncateHex(memo.recipient_address)}
                        </span>
                      </div>
                      <span className="text-[#94A3B8]">
                        {formatRelativeTime(memo.created_at)}
                      </span>
                    </div>

                    {memo.tx_hash ? (
                      <a
                        href={getExplorerTxUrl(memo.tx_hash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-[#36C5D9] hover:underline"
                      >
                        <span>Tx {truncateHex(memo.tx_hash, 8, 6)}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}

                    {decrypted ? (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-[#F1F5FC]">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                          Decrypted Message
                        </p>
                        <p className="mt-1 break-words text-xs">{decrypted}</p>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Input
                          type="password"
                          value={decryptKeys[memo.id] ?? ""}
                          onChange={(e) =>
                            setDecryptKeys((prev) => ({
                              ...prev,
                              [memo.id]: e.target.value,
                            }))
                          }
                          placeholder="Enter decryption passphrase…"
                          className="h-8 flex-1 font-mono text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleDecryptMemo(memo)}
                        >
                          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Decrypt</span>
                        </Button>
                      </div>
                    )}

                    {errText ? (
                      <p className="text-[11px] text-red-300">{errText}</p>
                    ) : null}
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
