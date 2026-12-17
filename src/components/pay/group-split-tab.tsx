"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { decodeEventLog, keccak256, toHex, type Address } from "viem";
import {
  useAccount,
  usePublicClient,
  useSendTransaction,
  useWriteContract,
} from "wagmi";
import { getExplorerTxUrl, QMS_TESTNET } from "@/config/network";
import {
  getGroupSplitContractAddress,
  QMS_GROUP_SPLIT_ABI,
} from "@/contracts/qmsGroupSplit";
import { formatQms } from "@/lib/format";
import type { GroupBillRecord } from "@/lib/persistence";
import {
  computeEqualSplitShares,
  parseQmsAmountWei,
  validateCustomSplitShares,
} from "@/lib/validation";
import { truncateHex } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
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

interface ParticipantDraft {
  address: string;
  amountQms: string;
}

interface GroupSplitTabProps {
  selectedSplitId?: string;
}

export function GroupSplitTab({ selectedSplitId }: GroupSplitTabProps) {
  const { address, chainId, isConnected } = useAccount();
  const publicClient = usePublicClient({ chainId: QMS_TESTNET.chainId });
  const { writeContractAsync } = useWriteContract();
  const { sendTransactionAsync } = useSendTransaction();
  const { authenticatedAddress, authError, signInWithWallet } = useQmsPulse();
  const { pushToast } = useToast();

  const contractAddress = getGroupSplitContractAddress();
  const isSessionReady =
    Boolean(address && authenticatedAddress) &&
    address!.toLowerCase() === authenticatedAddress!.toLowerCase();

  const [title, setTitle] = useState("");
  const [recipientAddress, setRecipientAddress] = useState("");
  const [totalAmountQms, setTotalAmountQms] = useState("");
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");
  const [participants, setParticipants] = useState<ParticipantDraft[]>([
    { address: "", amountQms: "" },
    { address: "", amountQms: "" },
  ]);

  const [creating, setCreating] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bills, setBills] = useState<GroupBillRecord[]>([]);
  const [focusedBill, setFocusedBill] = useState<GroupBillRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (address && !recipientAddress) {
      setRecipientAddress(address);
    }
  }, [address, recipientAddress]);

  const loadBills = useCallback(async () => {
    const tasks: Promise<void>[] = [];
    if (address) {
      tasks.push(
        fetch(`/api/splits?address=${encodeURIComponent(address)}`, {
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : { items: [] }))
          .then((d: { items?: GroupBillRecord[] }) => {
            setBills(d.items ?? []);
          })
      );
    } else {
      setBills([]);
    }

    if (selectedSplitId) {
      tasks.push(
        fetch(`/api/splits/${encodeURIComponent(selectedSplitId)}`, {
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : { item: null }))
          .then((d: { item?: GroupBillRecord | null }) => {
            setFocusedBill(d.item ?? null);
          })
      );
    } else {
      setFocusedBill(null);
    }

    await Promise.all(tasks);
  }, [address, selectedSplitId]);

  useEffect(() => {
    void loadBills();
  }, [loadBills]);

  function updateParticipant(
    index: number,
    patch: Partial<ParticipantDraft>
  ) {
    setParticipants((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  }

  function addParticipant() {
    if (participants.length >= 50) return;
    setParticipants((prev) => [...prev, { address: "", amountQms: "" }]);
  }

  function removeParticipant(index: number) {
    if (participants.length <= 2) return;
    setParticipants((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleCreateBill(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!isConnected || !address) {
      setErrorMsg("Connect your wallet first.");
      return;
    }

    if (!title.trim()) {
      setErrorMsg("Enter a Bill Title first.");
      return;
    }

    try {
      const totalWei = parseQmsAmountWei(totalAmountQms);
      const computedShares =
        splitMode === "equal"
          ? computeEqualSplitShares(
              totalWei,
              participants.map((p) => p.address)
            )
          : validateCustomSplitShares(
              totalWei,
              participants.map((p) => ({
                address: p.address,
                amount: p.amountQms,
              }))
            );

      setCreating(true);

      if (!isSessionReady) {
        const signed = await signInWithWallet();
        if (!signed) {
          throw new Error("Wallet signature verification is required.");
        }
      }

      let onchainBillId: string | null = null;
      let creationTxHash: string | null = null;

      if (contractAddress && chainId === QMS_TESTNET.chainId) {
        const externalRef = keccak256(
          toHex(`${address}-${Date.now()}-${title.trim()}`)
        );
        const hash = await writeContractAsync({
          address: contractAddress,
          abi: QMS_GROUP_SPLIT_ABI,
          functionName: "createBill",
          args: [
            recipientAddress.trim() as Address,
            computedShares.map((s) => s.address),
            computedShares.map((s) => s.shareWei),
            title.trim(),
            externalRef,
          ],
          chainId: QMS_TESTNET.chainId,
        });
        creationTxHash = hash;

        if (publicClient) {
          const receipt = await publicClient.waitForTransactionReceipt({ hash });
          for (const log of receipt.logs) {
            try {
              const decoded = decodeEventLog({
                abi: QMS_GROUP_SPLIT_ABI,
                data: log.data,
                topics: log.topics,
              });
              if (decoded.eventName === "BillCreated") {
                onchainBillId = decoded.args.billId.toString();
                break;
              }
            } catch {
              // Ignore unrelated log entries
            }
          }
        }
      }

      const res = await fetch("/api/splits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          recipientAddress: recipientAddress.trim(),
          splitMode,
          totalAmountQms: totalAmountQms.trim(),
          participants: participants.map((p) => ({
            address: p.address.trim(),
            amountQms: splitMode === "custom" ? p.amountQms.trim() : undefined,
          })),
          onchainBillId: onchainBillId ?? undefined,
          contractAddress: contractAddress ?? undefined,
          creationTxHash: creationTxHash ?? undefined,
        }),
      });

      const data = (await res.json()) as {
        item?: GroupBillRecord;
        error?: string;
      };
      if (!res.ok || !data.item) {
        throw new Error(data.error || "Failed to save Group Split bill.");
      }

      setTitle("");
      setTotalAmountQms("");
      setParticipants([
        { address: "", amountQms: "" },
        { address: "", amountQms: "" },
      ]);
      pushToast({
        title: "Group Split created",
        description: data.item.title,
        variant: "success",
      });
      await loadBills();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to create Group Split.";
      setErrorMsg(msg);
      pushToast({ title: "Split creation failed", description: msg, variant: "error" });
    } finally {
      setCreating(false);
    }
  }

  async function handlePayMyShare(
    bill: GroupBillRecord,
    shareWei: string
  ) {
    setErrorMsg(null);
    if (!isConnected || !address) {
      setErrorMsg("Connect your wallet to pay your share.");
      return;
    }
    if (chainId !== QMS_TESTNET.chainId) {
      setErrorMsg(`Switch to ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}) first.`);
      return;
    }

    setPayingBillId(bill.id);
    try {
      let txHash: `0x${string}`;
      const shareBigInt = BigInt(shareWei);

      if (bill.contract_address && bill.onchain_bill_id) {
        const payRef = keccak256(toHex(`${bill.id}:${address.toLowerCase()}`));
        txHash = await writeContractAsync({
          address: bill.contract_address as Address,
          abi: QMS_GROUP_SPLIT_ABI,
          functionName: "payShare",
          args: [BigInt(bill.onchain_bill_id), payRef],
          value: shareBigInt,
          chainId: QMS_TESTNET.chainId,
        });
      } else {
        txHash = await sendTransactionAsync({
          to: bill.recipient_address as Address,
          value: shareBigInt,
          chainId: QMS_TESTNET.chainId,
        });
      }

      if (publicClient) {
        await publicClient.waitForTransactionReceipt({ hash: txHash });
      }

      const verifyRes = await fetch(
        `/api/splits/${encodeURIComponent(bill.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            participantAddress: address,
            txHash,
          }),
        }
      );

      const verifyData = (await verifyRes.json()) as { error?: string };
      if (!verifyRes.ok) {
        throw new Error(
          verifyData.error || "On-chain verification failed for share payment."
        );
      }

      pushToast({
        title: "Group share settled",
        description: `Verified payment for ${bill.title}.`,
        variant: "success",
      });
      await loadBills();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Share payment cancelled or failed.";
      setErrorMsg(msg);
      pushToast({ title: "Share payment failed", description: msg, variant: "error" });
    } finally {
      setPayingBillId(null);
    }
  }

  async function copyBillLink(id: string) {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/pay?tab=split&split=${id}`
        : `/pay?tab=split&split=${id}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    pushToast({ title: "Group Split link copied", variant: "info" });
    setTimeout(() => setCopiedId(null), 1800);
  }

  const displayedBills = focusedBill
    ? [focusedBill, ...bills.filter((b) => b.id !== focusedBill.id)]
    : bills;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Create Group Split</CardTitle>
              <CardDescription>
                Split a QMS bill equally or with custom participant shares,
                with verified on-chain settlement.
              </CardDescription>
            </div>
            <Badge
              variant={contractAddress ? "success" : "secondary"}
              className="font-mono text-[11px]"
            >
              {contractAddress
                ? `Contract ${truncateHex(contractAddress)}`
                : "Direct Settlement Verification"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleCreateBill} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="split-title"
                  className="text-xs font-medium text-foreground"
                >
                  Bill Title
                </label>
                <Input
                  id="split-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Validator Testnet Ops"
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="split-total"
                  className="text-xs font-medium text-foreground"
                >
                  Total Amount (QMS)
                </label>
                <Input
                  id="split-total"
                  inputMode="decimal"
                  value={totalAmountQms}
                  onChange={(e) => setTotalAmountQms(e.target.value)}
                  placeholder="e.g. 1.5"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="split-recipient"
                className="text-xs font-medium text-foreground"
              >
                Recipient Wallet
              </label>
              <Input
                id="split-recipient"
                value={recipientAddress}
                onChange={(e) => setRecipientAddress(e.target.value)}
                placeholder="0x..."
                className="font-mono text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex rounded-md border border-border bg-background p-1">
                  <button
                    type="button"
                    onClick={() => setSplitMode("equal")}
                    className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                      splitMode === "equal"
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Equal Split
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitMode("custom")}
                    className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                      splitMode === "custom"
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Custom Shares
                  </button>
                </div>

                {splitMode === "equal" && totalAmountQms.trim() ? (
                  <span className="font-mono text-[11px] text-[#36C5D9]">
                    {(() => {
                      try {
                        const wei = parseQmsAmountWei(totalAmountQms);
                        const perHead = wei / BigInt(participants.length);
                        return `${participants.length} participants · ~${formatQms(perHead, 6)} QMS each`;
                      } catch {
                        return "";
                      }
                    })()}
                  </span>
                ) : null}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addParticipant}
                disabled={participants.length >= 50}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Participant</span>
              </Button>
            </div>

            <div className="space-y-2">
              {participants.map((row, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center"
                >
                  <Input
                    value={row.address}
                    onChange={(e) =>
                      updateParticipant(idx, { address: e.target.value })
                    }
                    placeholder={`Participant ${idx + 1} wallet (0x...)`}
                    aria-label={`Participant ${idx + 1} address`}
                    className="flex-1 font-mono text-xs"
                  />
                  {splitMode === "custom" ? (
                    <Input
                      inputMode="decimal"
                      value={row.amountQms}
                      onChange={(e) =>
                        updateParticipant(idx, { amountQms: e.target.value })
                      }
                      placeholder="Share (QMS)"
                      aria-label={`Participant ${idx + 1} share`}
                      className="w-full font-mono text-xs sm:w-40"
                    />
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeParticipant(idx)}
                    disabled={participants.length <= 2}
                    aria-label={`Remove participant ${idx + 1}`}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>

            {errorMsg || authError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg ?? authError}</span>
              </div>
            ) : null}

            <Button type="submit" disabled={creating || !isConnected}>
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creating Group Split…</span>
                </>
              ) : (
                <>
                  <Users className="h-4 w-4" />
                  <span>Create Group Bill</span>
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Group Bills</CardTitle>
          <CardDescription>
            Track individual participant contributions, remaining balances, and
            verified settlement receipts.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {displayedBills.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" aria-hidden="true" />}
              title="No Group Split bills yet"
              description={
                isConnected
                  ? "Create a group bill above to split expenses across participant wallets."
                  : "Connect your wallet to view Group Split bills you created or participate in."
              }
            />
          ) : (
            <div className="space-y-4">
              {displayedBills.map((bill) => {
                const totalWei = BigInt(bill.total_amount_wei);
                const paidWei = bill.participants.reduce(
                  (acc, p) => acc + BigInt(p.paid_wei),
                  0n
                );
                const remainingWei =
                  totalWei > paidWei ? totalWei - paidWei : 0n;

                const myEntry = address
                  ? bill.participants.find(
                      (p) =>
                        p.participant_address.toLowerCase() ===
                        address.toLowerCase()
                    )
                  : undefined;

                return (
                  <div
                    key={bill.id}
                    className="space-y-4 rounded-lg border border-border bg-background/60 p-4"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold text-foreground">
                            {bill.title}
                          </h4>
                          <Badge
                            variant={
                              bill.status === "settled"
                                ? "success"
                                : bill.status === "partial"
                                  ? "warning"
                                  : "cyan"
                            }
                          >
                            {bill.status.toUpperCase()}
                          </Badge>
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {bill.split_mode}
                          </Badge>
                        </div>
                        <p className="mt-1 font-mono text-xs text-muted-foreground">
                          Recipient {truncateHex(bill.recipient_address)} ·
                          Total {formatQms(bill.total_amount_wei, 4)} QMS ·
                          Remaining{" "}
                          <span className="text-accent">
                            {formatQms(remainingWei, 4)} QMS
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void copyBillLink(bill.id)}
                        >
                          {copiedId === bill.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>Share Bill</span>
                        </Button>

                        {myEntry && myEntry.status === "pending" ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={payingBillId === bill.id}
                            onClick={() =>
                              void handlePayMyShare(bill, myEntry.share_wei)
                            }
                          >
                            {payingBillId === bill.id ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>Paying…</span>
                              </>
                            ) : (
                              <>
                                <Send className="h-3.5 w-3.5" />
                                <span>
                                  Pay My Share ({formatQms(myEntry.share_wei, 4)}{" "}
                                  QMS)
                                </span>
                              </>
                            )}
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <div className="divide-y divide-border rounded-md border border-border bg-card/50">
                      {bill.participants.map((p) => (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-foreground">
                              {truncateHex(p.participant_address)}
                            </span>
                            {address &&
                            p.participant_address.toLowerCase() ===
                              address.toLowerCase() ? (
                              <Badge variant="outline" className="text-[10px]">
                                You
                              </Badge>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="font-mono text-muted-foreground">
                              {formatQms(p.share_wei, 4)} QMS
                            </span>
                            {p.status === "paid" ? (
                              <span className="inline-flex items-center gap-1 text-emerald-300">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Paid</span>
                                {p.tx_hash ? (
                                  <a
                                    href={getExplorerTxUrl(p.tx_hash)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-accent hover:underline"
                                    aria-label="View share payment on explorer"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : null}
                              </span>
                            ) : (
                              <Badge variant="outline" className="text-[10px]">
                                Pending
                              </Badge>
                            )}
                          </div>
                        </div>
                      ))}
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
