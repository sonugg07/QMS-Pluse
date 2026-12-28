import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSupabaseAdmin } from "./supabase";

export type PersistenceBackend = "supabase" | "local-file";

export interface PaymentRequestRecord {
  id: string;
  creator_address: string;
  recipient_address: string;
  amount_wei: string;
  received_wei: string;
  description: string;
  status: "pending" | "partial" | "paid" | "cancelled";
  tx_hash: string | null;
  created_at: string;
  settled_at: string | null;
}

export interface GroupParticipantRecord {
  id: string;
  bill_id: string;
  participant_address: string;
  share_wei: string;
  paid_wei: string;
  status: "pending" | "paid";
  tx_hash: string | null;
  paid_at: string | null;
}

export interface GroupBillRecord {
  id: string;
  onchain_bill_id: string | null;
  contract_address: string | null;
  creator_address: string;
  recipient_address: string;
  title: string;
  description: string;
  split_mode: "equal" | "custom";
  total_amount_wei: string;
  status: "open" | "partial" | "settled" | "cancelled";
  creation_tx_hash: string | null;
  created_at: string;
  participants: GroupParticipantRecord[];
}

export type VerifiedTxCategory =
  | "send"
  | "receive"
  | "payment_request"
  | "group_split"
  | "private_invoice"
  | "strategy_deposit"
  | "strategy_withdraw"
  | "governance_vote"
  | "reward_claim"
  | "memo_create"
  | "memo_claim"
  | "memo_refund";

export interface VerifiedTransactionRecord {
  tx_hash: string;
  chain_id: number;
  from_address: string;
  to_address: string | null;
  amount_wei: string;
  status: "pending" | "confirmed" | "failed";
  block_number: number | null;
  confirmations: number;
  category: VerifiedTxCategory;
  reference_id: string | null;
  note: string | null;
  verified_at: string;
}

export interface UserPreferencesRecord {
  wallet_address: string;
  display_name: string | null;
  backup_rpc_url: string | null;
  compact_addresses: boolean;
  strategy_alerts: boolean;
  updated_at: string;
}

export type MemoCodeStatus = "unused" | "used" | "expired";
export type MemoPaymentStatus =
  | "none"
  | "locked"
  | "claimed"
  | "expired"
  | "refunded";

export interface EncryptedMemoRecord {
  id: string;
  memo_id?: string | null;
  contract_address?: string | null;
  sender_address: string;
  recipient_address: string;
  tx_hash: string | null;
  algorithm: "AES-GCM-256";
  ciphertext: string;
  iv: string;
  salt: string;
  key_id: string;
  expires_at?: string | null;
  access_code_hash?: string | null;
  code_status?: MemoCodeStatus;
  redeemed_at?: string | null;
  redeemed_by?: string | null;
  has_payment?: boolean;
  payment_token?: string | null;
  payment_symbol?: string | null;
  payment_name?: string | null;
  payment_decimals?: number | null;
  payment_amount_wei?: string | null;
  payment_status?: MemoPaymentStatus;
  claim_tx_hash?: string | null;
  refund_tx_hash?: string | null;
  payment_settled_at?: string | null;
  is_onchain_only?: boolean;
  created_at: string;
}

export type PublicEncryptedMemoRecord = Omit<
  EncryptedMemoRecord,
  "access_code_hash"
>;

export interface PrivateInvoiceRecord {
  id: string;
  creator_address: string;
  payer_address: string | null;
  recipient_address: string;
  amount_wei: string;
  encrypted_payload: string;
  iv: string;
  salt: string;
  public_summary: string;
  status: "pending" | "paid" | "cancelled";
  tx_hash: string | null;
  paid_by: string | null;
  block_number: number | null;
  created_at: string;
  settled_at: string | null;
}

export interface StrategyRecord {
  id: string;
  wallet_address: string;
  contract_address: string;
  strategy_id: string | null;
  amount_wei: string;
  lock_duration_seconds: number;
  terms_summary: string;
  status: "active" | "withdrawn" | "cancelled";
  deposit_tx_hash: string;
  withdraw_tx_hash: string | null;
  reward_wei: string;
  started_at: string;
  unlock_at: string;
  withdrawn_at: string | null;
}

export interface GovernanceActivityRecord {
  id: string;
  wallet_address: string;
  contract_address: string;
  action_type: "vote" | "claim";
  proposal_id: string | null;
  support: number | null;
  amount_wei: string;
  tx_hash: string;
  block_number: number | null;
  created_at: string;
}

interface AuthNonceRow {
  nonce: string;
  wallet_address: string;
  expires_at: string;
  used_at: string | null;
}

interface PaymentReferenceRow {
  id: string;
  reference_type:
    | "payment_request"
    | "group_split"
    | "direct_transfer"
    | "private_invoice";
  reference_id: string;
  tx_hash: string;
  from_address: string;
  to_address: string;
  amount_wei: string;
  block_number: number;
  verified_at: string;
}

interface LocalStoreData {
  user_profiles: Array<{
    wallet_address: string;
    display_name: string | null;
    created_at: string;
    last_seen_at: string;
  }>;
  user_preferences?: Array<{
    wallet_address: string;
    backup_rpc_url: string | null;
    compact_addresses: boolean;
    strategy_alerts: boolean;
    updated_at: string;
  }>;
  auth_nonces: AuthNonceRow[];
  payment_requests: PaymentRequestRecord[];
  group_bills: Array<Omit<GroupBillRecord, "participants">>;
  group_participants: GroupParticipantRecord[];
  payment_references: PaymentReferenceRow[];
  verified_transactions: VerifiedTransactionRecord[];
  encrypted_memos?: EncryptedMemoRecord[];
  deployed_memo_escrow_address?: string | null;
  private_invoices?: PrivateInvoiceRecord[];
  strategy_records?: StrategyRecord[];
  governance_activity?: GovernanceActivityRecord[];
}

const DEFAULT_STORE_PATH =
  process.env.VERCEL === "1"
    ? path.join(os.tmpdir(), "qms-pulse.json")
    : path.join(process.cwd(), ".data", "qms-pulse.json");

const globalForStore = globalThis as unknown as {
  __qmsPulseMemoryStore?: LocalStoreData;
};

function createEmptyStore(): LocalStoreData {
  return {
    user_profiles: [],
    user_preferences: [],
    auth_nonces: [],
    payment_requests: [],
    group_bills: [],
    group_participants: [],
    payment_references: [],
    verified_transactions: [],
    encrypted_memos: [],
    private_invoices: [],
    strategy_records: [],
    governance_activity: [],
  };
}

function getLocalStorePath(): string {
  return process.env.QMS_LOCAL_STORE_PATH?.trim() || DEFAULT_STORE_PATH;
}

function readLocalStore(): LocalStoreData {
  const filePath = getLocalStorePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw) as LocalStoreData;
      globalForStore.__qmsPulseMemoryStore = parsed;
      return parsed;
    }
  } catch {
    // Fall back to in-memory store on read-only environments
  }
  if (!globalForStore.__qmsPulseMemoryStore) {
    globalForStore.__qmsPulseMemoryStore = createEmptyStore();
  }
  return globalForStore.__qmsPulseMemoryStore;
}

function writeLocalStore(data: LocalStoreData): void {
  globalForStore.__qmsPulseMemoryStore = data;
  const filePath = getLocalStorePath();
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch {
    // Keep working in memory when disk is read-only
  }
}

export function getActivePersistenceBackend(): PersistenceBackend {
  return getSupabaseAdmin() ? "supabase" : "local-file";
}

export class DuplicatePaymentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuplicatePaymentError";
  }
}

export async function createAuthNonce(
  walletAddress: string,
  nonce: string,
  expiresAtIso: string
): Promise<void> {
  const addr = walletAddress.toLowerCase();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { error } = await supabase.from("auth_nonces").insert({
      nonce,
      wallet_address: addr,
      expires_at: expiresAtIso,
    });
    if (error) throw new Error(`Failed to persist auth nonce: ${error.message}`);
    return;
  }

  const store = readLocalStore();
  store.auth_nonces.push({
    nonce,
    wallet_address: addr,
    expires_at: expiresAtIso,
    used_at: null,
  });
  writeLocalStore(store);
}

export async function consumeAuthNonce(
  walletAddress: string,
  nonce: string
): Promise<boolean> {
  const addr = walletAddress.toLowerCase();
  const nowIso = new Date().toISOString();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data, error } = await supabase
      .from("auth_nonces")
      .update({ used_at: nowIso })
      .eq("nonce", nonce)
      .eq("wallet_address", addr)
      .is("used_at", null)
      .gt("expires_at", nowIso)
      .select("nonce")
      .maybeSingle();

    if (error) throw new Error(`Nonce check failed: ${error.message}`);
    return Boolean(data);
  }

  const store = readLocalStore();
  const row = store.auth_nonces.find(
    (item) => item.nonce === nonce && item.wallet_address === addr
  );
  if (!row || row.used_at !== null || Date.parse(row.expires_at) <= Date.now()) {
    return false;
  }
  row.used_at = nowIso;
  writeLocalStore(store);
  return true;
}

export async function upsertUserProfile(walletAddress: string): Promise<void> {
  const addr = walletAddress.toLowerCase();
  const nowIso = new Date().toISOString();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { error } = await supabase
      .from("user_profiles")
      .upsert(
        { wallet_address: addr, last_seen_at: nowIso },
        { onConflict: "wallet_address" }
      );
    if (error) throw new Error(`Failed to upsert user profile: ${error.message}`);
    return;
  }

  const store = readLocalStore();
  const existing = store.user_profiles.find((p) => p.wallet_address === addr);
  if (existing) {
    existing.last_seen_at = nowIso;
  } else {
    store.user_profiles.push({
      wallet_address: addr,
      display_name: null,
      created_at: nowIso,
      last_seen_at: nowIso,
    });
  }
  writeLocalStore(store);
}

export async function createPaymentRequest(input: {
  creatorAddress: string;
  recipientAddress: string;
  amountWei: string;
  description: string;
}): Promise<PaymentRequestRecord> {
  const supabase = getSupabaseAdmin();
  const payload = {
    creator_address: input.creatorAddress.toLowerCase(),
    recipient_address: input.recipientAddress.toLowerCase(),
    amount_wei: input.amountWei,
    received_wei: "0",
    description: input.description.trim(),
    status: "pending" as const,
    tx_hash: null,
  };

  if (supabase) {
    const { data, error } = await supabase
      .from("payment_requests")
      .insert(payload)
      .select("*")
      .single();
    if (error) {
      throw new Error(`Failed to create payment request: ${error.message}`);
    }
    return data as PaymentRequestRecord;
  }

  const store = readLocalStore();
  const record: PaymentRequestRecord = {
    id: crypto.randomUUID(),
    ...payload,
    created_at: new Date().toISOString(),
    settled_at: null,
  };
  store.payment_requests.unshift(record);
  writeLocalStore(store);
  return record;
}

export async function getPaymentRequestById(
  id: string
): Promise<PaymentRequestRecord | null> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("payment_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as PaymentRequestRecord | null) ?? null;
  }

  const store = readLocalStore();
  return store.payment_requests.find((r) => r.id === id) ?? null;
}

export async function listPaymentRequestsForAddress(
  address: string
): Promise<PaymentRequestRecord[]> {
  const addr = address.toLowerCase();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("payment_requests")
      .select("*")
      .or(`creator_address.eq.${addr},recipient_address.eq.${addr}`)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data as PaymentRequestRecord[]) ?? [];
  }

  const store = readLocalStore();
  return store.payment_requests
    .filter((r) => r.creator_address === addr || r.recipient_address === addr)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function recordPaymentRequestSettlement(input: {
  id: string;
  txHash: string;
  fromAddress: string;
  toAddress: string;
  amountWei: string;
  blockNumber: number;
}): Promise<PaymentRequestRecord> {
  const txHashLower = input.txHash.toLowerCase();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data: existingRef } = await supabase
      .from("payment_references")
      .select("id")
      .eq("tx_hash", txHashLower)
      .maybeSingle();
    if (existingRef) {
      throw new DuplicatePaymentError(
        "This transaction hash has already been processed."
      );
    }

    const existingReq = await getPaymentRequestById(input.id);
    if (!existingReq) {
      throw new Error("Payment request not found.");
    }
    if (existingReq.status === "paid") {
      throw new DuplicatePaymentError("Payment request is already fully paid.");
    }

    const nextReceived =
      BigInt(existingReq.received_wei) + BigInt(input.amountWei);
    const target = BigInt(existingReq.amount_wei);
    const nextStatus = nextReceived >= target ? "paid" : "partial";
    const nowIso = new Date().toISOString();

    const { error: refErr } = await supabase.from("payment_references").insert({
      reference_type: "payment_request",
      reference_id: input.id,
      tx_hash: txHashLower,
      from_address: input.fromAddress.toLowerCase(),
      to_address: input.toAddress.toLowerCase(),
      amount_wei: input.amountWei,
      block_number: input.blockNumber,
    });
    if (refErr) {
      throw new DuplicatePaymentError(
        "Duplicate transaction hash rejected by database constraint."
      );
    }

    const { data: updated, error: updErr } = await supabase
      .from("payment_requests")
      .update({
        received_wei: nextReceived.toString(),
        status: nextStatus,
        tx_hash: txHashLower,
        settled_at: nextStatus === "paid" ? nowIso : null,
      })
      .eq("id", input.id)
      .select("*")
      .single();

    if (updErr) throw new Error(updErr.message);
    return updated as PaymentRequestRecord;
  }

  const store = readLocalStore();
  if (store.payment_references.some((r) => r.tx_hash === txHashLower)) {
    throw new DuplicatePaymentError(
      "This transaction hash has already been processed."
    );
  }
  const req = store.payment_requests.find((r) => r.id === input.id);
  if (!req) throw new Error("Payment request not found.");
  if (req.status === "paid") {
    throw new DuplicatePaymentError("Payment request is already fully paid.");
  }

  const nextReceived = BigInt(req.received_wei) + BigInt(input.amountWei);
  const nextStatus = nextReceived >= BigInt(req.amount_wei) ? "paid" : "partial";
  const nowIso = new Date().toISOString();

  store.payment_references.push({
    id: crypto.randomUUID(),
    reference_type: "payment_request",
    reference_id: input.id,
    tx_hash: txHashLower,
    from_address: input.fromAddress.toLowerCase(),
    to_address: input.toAddress.toLowerCase(),
    amount_wei: input.amountWei,
    block_number: input.blockNumber,
    verified_at: nowIso,
  });

  req.received_wei = nextReceived.toString();
  req.status = nextStatus;
  req.tx_hash = txHashLower;
  req.settled_at = nextStatus === "paid" ? nowIso : null;
  writeLocalStore(store);
  return req;
}

export async function createGroupBill(input: {
  onchainBillId: string | null;
  contractAddress: string | null;
  creatorAddress: string;
  recipientAddress: string;
  title: string;
  description: string;
  splitMode: "equal" | "custom";
  totalAmountWei: string;
  creationTxHash: string | null;
  participants: Array<{ address: string; shareWei: string }>;
}): Promise<GroupBillRecord> {
  const supabase = getSupabaseAdmin();
  const billPayload = {
    onchain_bill_id: input.onchainBillId,
    contract_address: input.contractAddress?.toLowerCase() ?? null,
    creator_address: input.creatorAddress.toLowerCase(),
    recipient_address: input.recipientAddress.toLowerCase(),
    title: input.title.trim(),
    description: input.description.trim(),
    split_mode: input.splitMode,
    total_amount_wei: input.totalAmountWei,
    status: "open" as const,
    creation_tx_hash: input.creationTxHash?.toLowerCase() ?? null,
  };

  if (supabase) {
    const { data: bill, error: billErr } = await supabase
      .from("group_bills")
      .insert(billPayload)
      .select("*")
      .single();
    if (billErr) throw new Error(billErr.message);

    const participantRows = input.participants.map((p) => ({
      bill_id: (bill as { id: string }).id,
      participant_address: p.address.toLowerCase(),
      share_wei: p.shareWei,
      paid_wei: "0",
      status: "pending" as const,
      tx_hash: null,
      paid_at: null,
    }));

    const { data: parts, error: partsErr } = await supabase
      .from("group_participants")
      .insert(participantRows)
      .select("*");
    if (partsErr) throw new Error(partsErr.message);

    return {
      ...(bill as Omit<GroupBillRecord, "participants">),
      participants: (parts as GroupParticipantRecord[]) ?? [],
    };
  }

  const store = readLocalStore();
  const billId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const billRow: Omit<GroupBillRecord, "participants"> = {
    id: billId,
    ...billPayload,
    created_at: createdAt,
  };
  const partRows: GroupParticipantRecord[] = input.participants.map((p) => ({
    id: crypto.randomUUID(),
    bill_id: billId,
    participant_address: p.address.toLowerCase(),
    share_wei: p.shareWei,
    paid_wei: "0",
    status: "pending",
    tx_hash: null,
    paid_at: null,
  }));

  store.group_bills.unshift(billRow);
  store.group_participants.push(...partRows);
  writeLocalStore(store);

  return {
    ...billRow,
    participants: partRows,
  };
}

export async function getGroupBillById(
  id: string
): Promise<GroupBillRecord | null> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data: bill, error } = await supabase
      .from("group_bills")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!bill) return null;

    const { data: parts, error: pErr } = await supabase
      .from("group_participants")
      .select("*")
      .eq("bill_id", id);
    if (pErr) throw new Error(pErr.message);

    return {
      ...(bill as Omit<GroupBillRecord, "participants">),
      participants: (parts as GroupParticipantRecord[]) ?? [],
    };
  }

  const store = readLocalStore();
  const bill = store.group_bills.find((b) => b.id === id);
  if (!bill) return null;
  const participants = store.group_participants.filter((p) => p.bill_id === id);
  return { ...bill, participants };
}

export async function listGroupBillsForAddress(
  address: string
): Promise<GroupBillRecord[]> {
  const addr = address.toLowerCase();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data: participantMatches } = await supabase
      .from("group_participants")
      .select("bill_id")
      .eq("participant_address", addr);

    const billIds = new Set<string>(
      (participantMatches ?? []).map((m) => (m as { bill_id: string }).bill_id)
    );

    const { data: directBills, error } = await supabase
      .from("group_bills")
      .select("*")
      .or(`creator_address.eq.${addr},recipient_address.eq.${addr}`)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);

    const allBillIds = Array.from(
      new Set([
        ...((directBills ?? []).map((b) => (b as { id: string }).id)),
        ...Array.from(billIds),
      ])
    );

    if (allBillIds.length === 0) return [];

    const { data: bills } = await supabase
      .from("group_bills")
      .select("*")
      .in("id", allBillIds)
      .order("created_at", { ascending: false });

    const { data: parts } = await supabase
      .from("group_participants")
      .select("*")
      .in("bill_id", allBillIds);

    const byBill = new Map<string, GroupParticipantRecord[]>();
    for (const p of (parts as GroupParticipantRecord[]) ?? []) {
      const list = byBill.get(p.bill_id) ?? [];
      list.push(p);
      byBill.set(p.bill_id, list);
    }

    return ((bills as Array<Omit<GroupBillRecord, "participants">>) ?? []).map(
      (b) => ({
        ...b,
        participants: byBill.get(b.id) ?? [],
      })
    );
  }

  const store = readLocalStore();
  const matchingBillIds = new Set(
    store.group_participants
      .filter((p) => p.participant_address === addr)
      .map((p) => p.bill_id)
  );
  return store.group_bills
    .filter(
      (b) =>
        b.creator_address === addr ||
        b.recipient_address === addr ||
        matchingBillIds.has(b.id)
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((b) => ({
      ...b,
      participants: store.group_participants.filter((p) => p.bill_id === b.id),
    }));
}

export async function recordGroupSplitPayment(input: {
  billId: string;
  participantAddress: string;
  txHash: string;
  fromAddress: string;
  toAddress: string;
  amountWei: string;
  blockNumber: number;
}): Promise<GroupBillRecord> {
  const txHashLower = input.txHash.toLowerCase();
  const participantLower = input.participantAddress.toLowerCase();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data: existingRef } = await supabase
      .from("payment_references")
      .select("id")
      .eq("tx_hash", txHashLower)
      .maybeSingle();
    if (existingRef) {
      throw new DuplicatePaymentError(
        "This transaction hash has already been recorded."
      );
    }

    const bill = await getGroupBillById(input.billId);
    if (!bill) throw new Error("Group bill not found.");

    const participant = bill.participants.find(
      (p) => p.participant_address === participantLower
    );
    if (!participant) {
      throw new Error("Wallet is not registered as a participant in this bill.");
    }
    if (participant.status === "paid") {
      throw new DuplicatePaymentError(
        "This participant has already settled their share."
      );
    }

    const nowIso = new Date().toISOString();
    const { error: refErr } = await supabase.from("payment_references").insert({
      reference_type: "group_split",
      reference_id: input.billId,
      tx_hash: txHashLower,
      from_address: input.fromAddress.toLowerCase(),
      to_address: input.toAddress.toLowerCase(),
      amount_wei: input.amountWei,
      block_number: input.blockNumber,
    });
    if (refErr) {
      throw new DuplicatePaymentError(
        "Duplicate transaction hash rejected by database."
      );
    }

    const nextPaidWei = BigInt(participant.paid_wei) + BigInt(input.amountWei);
    const shareTarget = BigInt(participant.share_wei);
    const participantStatus = nextPaidWei >= shareTarget ? "paid" : "pending";

    const { error: partErr } = await supabase
      .from("group_participants")
      .update({
        paid_wei: nextPaidWei.toString(),
        status: participantStatus,
        tx_hash: txHashLower,
        paid_at: participantStatus === "paid" ? nowIso : null,
      })
      .eq("id", participant.id);
    if (partErr) throw new Error(partErr.message);

    const updatedBill = await getGroupBillById(input.billId);
    if (!updatedBill) throw new Error("Failed to reload group bill.");

    const allPaid = updatedBill.participants.every((p) => p.status === "paid");
    const anyPaid = updatedBill.participants.some((p) => BigInt(p.paid_wei) > 0n);
    const nextBillStatus = allPaid ? "settled" : anyPaid ? "partial" : "open";

    await supabase
      .from("group_bills")
      .update({ status: nextBillStatus })
      .eq("id", input.billId);

    return (await getGroupBillById(input.billId))!;
  }

  const store = readLocalStore();
  if (store.payment_references.some((r) => r.tx_hash === txHashLower)) {
    throw new DuplicatePaymentError(
      "This transaction hash has already been recorded."
    );
  }

  const bill = store.group_bills.find((b) => b.id === input.billId);
  if (!bill) throw new Error("Group bill not found.");
  const parts = store.group_participants.filter((p) => p.bill_id === input.billId);
  const participant = parts.find((p) => p.participant_address === participantLower);
  if (!participant) {
    throw new Error("Wallet is not registered as a participant in this bill.");
  }
  if (participant.status === "paid") {
    throw new DuplicatePaymentError(
      "This participant has already settled their share."
    );
  }

  const nowIso = new Date().toISOString();
  store.payment_references.push({
    id: crypto.randomUUID(),
    reference_type: "group_split",
    reference_id: input.billId,
    tx_hash: txHashLower,
    from_address: input.fromAddress.toLowerCase(),
    to_address: input.toAddress.toLowerCase(),
    amount_wei: input.amountWei,
    block_number: input.blockNumber,
    verified_at: nowIso,
  });

  const nextPaidWei = BigInt(participant.paid_wei) + BigInt(input.amountWei);
  participant.paid_wei = nextPaidWei.toString();
  participant.status =
    nextPaidWei >= BigInt(participant.share_wei) ? "paid" : "pending";
  participant.tx_hash = txHashLower;
  participant.paid_at = participant.status === "paid" ? nowIso : null;

  const allPaid = parts.every((p) => p.status === "paid");
  const anyPaid = parts.some((p) => BigInt(p.paid_wei) > 0n);
  bill.status = allPaid ? "settled" : anyPaid ? "partial" : "open";

  writeLocalStore(store);
  return { ...bill, participants: parts };
}

export async function recordVerifiedTransaction(
  tx: Omit<VerifiedTransactionRecord, "verified_at">
): Promise<VerifiedTransactionRecord> {
  const row: VerifiedTransactionRecord = {
    ...tx,
    tx_hash: tx.tx_hash.toLowerCase(),
    from_address: tx.from_address.toLowerCase(),
    to_address: tx.to_address?.toLowerCase() ?? null,
    verified_at: new Date().toISOString(),
  };

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("verified_transactions")
      .upsert(row, { onConflict: "tx_hash" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as VerifiedTransactionRecord;
  }

  const store = readLocalStore();
  const existingIdx = store.verified_transactions.findIndex(
    (item) => item.tx_hash === row.tx_hash
  );
  if (existingIdx >= 0) {
    store.verified_transactions[existingIdx] = row;
  } else {
    store.verified_transactions.unshift(row);
  }
  writeLocalStore(store);
  return row;
}

export async function listVerifiedTransactionsForAddress(
  address: string
): Promise<VerifiedTransactionRecord[]> {
  const addr = address.toLowerCase();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("verified_transactions")
      .select("*")
      .or(`from_address.eq.${addr},to_address.eq.${addr}`)
      .order("verified_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data as VerifiedTransactionRecord[]) ?? [];
  }

  const store = readLocalStore();
  return store.verified_transactions
    .filter((tx) => tx.from_address === addr || tx.to_address === addr)
    .sort((a, b) => b.verified_at.localeCompare(a.verified_at));
}

export async function getUserPreferences(
  address: string
): Promise<UserPreferencesRecord> {
  const addr = address.toLowerCase();
  const nowIso = new Date().toISOString();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const [{ data: profile }, { data: prefs }] = await Promise.all([
      supabase
        .from("user_profiles")
        .select("display_name")
        .eq("wallet_address", addr)
        .maybeSingle(),
      supabase
        .from("user_preferences")
        .select("*")
        .eq("wallet_address", addr)
        .maybeSingle(),
    ]);

    return {
      wallet_address: addr,
      display_name:
        (profile as { display_name?: string | null } | null)?.display_name ??
        null,
      backup_rpc_url:
        (prefs as { backup_rpc_url?: string | null } | null)?.backup_rpc_url ??
        null,
      compact_addresses:
        (prefs as { compact_addresses?: boolean } | null)?.compact_addresses ??
        true,
      strategy_alerts:
        (prefs as { strategy_alerts?: boolean } | null)?.strategy_alerts ?? true,
      updated_at:
        (prefs as { updated_at?: string } | null)?.updated_at ?? nowIso,
    };
  }

  const store = readLocalStore();
  const profile = store.user_profiles.find((p) => p.wallet_address === addr);
  const prefs = (store.user_preferences ?? []).find(
    (p) => p.wallet_address === addr
  );

  return {
    wallet_address: addr,
    display_name: profile?.display_name ?? null,
    backup_rpc_url: prefs?.backup_rpc_url ?? null,
    compact_addresses: prefs?.compact_addresses ?? true,
    strategy_alerts: prefs?.strategy_alerts ?? true,
    updated_at: prefs?.updated_at ?? nowIso,
  };
}

export async function saveUserPreferences(input: {
  walletAddress: string;
  displayName: string | null;
  backupRpcUrl: string | null;
  compactAddresses: boolean;
  strategyAlerts: boolean;
}): Promise<UserPreferencesRecord> {
  const addr = input.walletAddress.toLowerCase();
  const nowIso = new Date().toISOString();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    await supabase.from("user_profiles").upsert(
      {
        wallet_address: addr,
        display_name: input.displayName,
        last_seen_at: nowIso,
      },
      { onConflict: "wallet_address" }
    );

    const { error } = await supabase.from("user_preferences").upsert(
      {
        wallet_address: addr,
        backup_rpc_url: input.backupRpcUrl,
        compact_addresses: input.compactAddresses,
        strategy_alerts: input.strategyAlerts,
        updated_at: nowIso,
      },
      { onConflict: "wallet_address" }
    );
    if (error) throw new Error(error.message);

    return {
      wallet_address: addr,
      display_name: input.displayName,
      backup_rpc_url: input.backupRpcUrl,
      compact_addresses: input.compactAddresses,
      strategy_alerts: input.strategyAlerts,
      updated_at: nowIso,
    };
  }

  const store = readLocalStore();
  const profile = store.user_profiles.find((p) => p.wallet_address === addr);
  if (profile) {
    profile.display_name = input.displayName;
    profile.last_seen_at = nowIso;
  } else {
    store.user_profiles.push({
      wallet_address: addr,
      display_name: input.displayName,
      created_at: nowIso,
      last_seen_at: nowIso,
    });
  }

  store.user_preferences = store.user_preferences ?? [];
  const existingIdx = store.user_preferences.findIndex(
    (p) => p.wallet_address === addr
  );
  const nextPref = {
    wallet_address: addr,
    backup_rpc_url: input.backupRpcUrl,
    compact_addresses: input.compactAddresses,
    strategy_alerts: input.strategyAlerts,
    updated_at: nowIso,
  };
  if (existingIdx >= 0) {
    store.user_preferences[existingIdx] = nextPref;
  } else {
    store.user_preferences.push(nextPref);
  }
  writeLocalStore(store);

  return {
    ...nextPref,
    display_name: input.displayName,
  };
}

function getAccessCodePepper(): string {
  const configured =
    process.env.QMS_MEMO_PEPPER?.trim() ||
    process.env.QMS_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "qms-pulse-memo-access-pepper";
  return crypto.createHash("sha256").update(configured).digest("hex");
}

export function hashAccessCodeCommitment(commitment: string): string {
  return crypto
    .createHmac("sha256", getAccessCodePepper())
    .update(commitment.trim().toLowerCase())
    .digest("hex");
}

export function sanitizeEncryptedMemo(
  record: EncryptedMemoRecord
): PublicEncryptedMemoRecord {
  const { access_code_hash: _omit, ...rest } = record;
  void _omit;

  const isExpiredNow =
    Boolean(rest.expires_at) && Date.parse(rest.expires_at!) <= Date.now();
  const effectiveCodeStatus: MemoCodeStatus =
    rest.code_status === "used"
      ? "used"
      : isExpiredNow
        ? "expired"
        : (rest.code_status ?? "unused");

  const effectivePaymentStatus: MemoPaymentStatus =
    rest.payment_status === "locked" && isExpiredNow
      ? "expired"
      : (rest.payment_status ?? (rest.has_payment ? "locked" : "none"));

  return {
    ...rest,
    code_status: effectiveCodeStatus,
    payment_status: effectivePaymentStatus,
  };
}

export async function createEncryptedMemo(input: {
  memoId?: string | null;
  contractAddress?: string | null;
  senderAddress: string;
  recipientAddress: string;
  txHash: string | null;
  ciphertext: string;
  iv: string;
  salt: string;
  keyId: string;
  expiresAt?: string | null;
  accessCodeCommitment?: string | null;
  hasPayment?: boolean;
  paymentToken?: string | null;
  paymentSymbol?: string | null;
  paymentName?: string | null;
  paymentDecimals?: number | null;
  paymentAmountWei?: string | null;
}): Promise<EncryptedMemoRecord> {
  const memoIdLower = input.memoId?.toLowerCase() ?? null;
  const hasPayment = Boolean(input.hasPayment && input.paymentAmountWei);
  const accessCodeHash = input.accessCodeCommitment
    ? hashAccessCodeCommitment(input.accessCodeCommitment)
    : null;

  const payload = {
    memo_id: memoIdLower,
    contract_address: input.contractAddress?.toLowerCase() ?? null,
    sender_address: input.senderAddress.toLowerCase(),
    recipient_address: input.recipientAddress.toLowerCase(),
    tx_hash: input.txHash?.toLowerCase() ?? null,
    algorithm: "AES-GCM-256" as const,
    ciphertext: input.ciphertext,
    iv: input.iv,
    salt: input.salt,
    key_id: input.keyId,
    expires_at: input.expiresAt ?? null,
    access_code_hash: accessCodeHash,
    code_status: "unused" as const,
    redeemed_at: null,
    redeemed_by: null,
    has_payment: hasPayment,
    payment_token: input.paymentToken?.toLowerCase() ?? null,
    payment_symbol: input.paymentSymbol ?? null,
    payment_name: input.paymentName ?? null,
    payment_decimals:
      typeof input.paymentDecimals === "number" ? input.paymentDecimals : null,
    payment_amount_wei: input.paymentAmountWei ?? null,
    payment_status: (hasPayment ? "locked" : "none") as MemoPaymentStatus,
    claim_tx_hash: null,
    refund_tx_hash: null,
    payment_settled_at: null,
  };

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("encrypted_memos")
      .insert(payload)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as EncryptedMemoRecord;
  }

  const store = readLocalStore();
  store.encrypted_memos = store.encrypted_memos ?? [];
  if (memoIdLower && store.encrypted_memos.some((m) => m.memo_id === memoIdLower)) {
    throw new DuplicatePaymentError("Memo ID already registered.");
  }
  const record: EncryptedMemoRecord = {
    id: crypto.randomUUID(),
    ...payload,
    created_at: new Date().toISOString(),
  };
  store.encrypted_memos.unshift(record);
  writeLocalStore(store);
  return record;
}

export async function listEncryptedMemosForAddress(
  address: string
): Promise<EncryptedMemoRecord[]> {
  const addr = address.toLowerCase();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("encrypted_memos")
      .select("*")
      .or(`sender_address.eq.${addr},recipient_address.eq.${addr}`)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data as EncryptedMemoRecord[]) ?? [];
  }

  const store = readLocalStore();
  return (store.encrypted_memos ?? [])
    .filter((m) => m.sender_address === addr || m.recipient_address === addr)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getEncryptedMemoByIdOrMemoId(
  idOrMemoId: string
): Promise<EncryptedMemoRecord | null> {
  const target = idOrMemoId.trim();
  const targetLower = target.toLowerCase();
  const isHexMemoId = /^0x[a-f0-9]{64}$/.test(targetLower);
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const col = isHexMemoId ? "memo_id" : "id";
    const { data, error } = await supabase
      .from("encrypted_memos")
      .select("*")
      .eq(col, isHexMemoId ? targetLower : target)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as EncryptedMemoRecord | null) ?? null;
  }

  const store = readLocalStore();
  return (
    (store.encrypted_memos ?? []).find((m) =>
      isHexMemoId ? m.memo_id === targetLower : m.id === target
    ) ?? null
  );
}

export type RedeemMemoResult =
  | { status: "redeemed"; memo: PublicEncryptedMemoRecord }
  | { status: "not_found" }
  | { status: "unauthorized" }
  | { status: "already_used" }
  | { status: "expired" }
  | { status: "invalid_code" };

/**
 * Atomically redeems a one-time access code for an encrypted memo.
 * - Unauthorized wallets, wrong codes, or expired memos NEVER consume the code.
 * - Concurrent calls race safely: only one atomic update transitions `unused -> used`.
 */
export async function redeemEncryptedMemoCode(input: {
  idOrMemoId: string;
  recipientAddress: string;
  redeemCommitment: string;
}): Promise<RedeemMemoResult> {
  const caller = input.recipientAddress.toLowerCase();
  const expectedHash = hashAccessCodeCommitment(input.redeemCommitment);
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const isHexMemoId = /^0x[a-f0-9]{64}$/.test(input.idOrMemoId.trim().toLowerCase());
  const lookupVal = isHexMemoId
    ? input.idOrMemoId.trim().toLowerCase()
    : input.idOrMemoId.trim();

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const existing = await getEncryptedMemoByIdOrMemoId(input.idOrMemoId);
    if (!existing) return { status: "not_found" };
    if (existing.recipient_address !== caller) return { status: "unauthorized" };
    if (existing.code_status === "used") return { status: "already_used" };
    if (existing.expires_at && Date.parse(existing.expires_at) <= nowMs) {
      return { status: "expired" };
    }
    if (
      !existing.access_code_hash ||
      existing.access_code_hash.length !== expectedHash.length ||
      !crypto.timingSafeEqual(
        Buffer.from(existing.access_code_hash, "utf8"),
        Buffer.from(expectedHash, "utf8")
      )
    ) {
      return { status: "invalid_code" };
    }

    const { data: updated, error } = await supabase
      .from("encrypted_memos")
      .update({
        code_status: "used",
        redeemed_at: nowIso,
        redeemed_by: caller,
      })
      .eq(isHexMemoId ? "memo_id" : "id", lookupVal)
      .eq("recipient_address", caller)
      .eq("code_status", "unused")
      .eq("access_code_hash", expectedHash)
      .select("*")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!updated) {
      const fresh = await getEncryptedMemoByIdOrMemoId(input.idOrMemoId);
      if (!fresh) return { status: "not_found" };
      if (fresh.code_status === "used") return { status: "already_used" };
      if (fresh.expires_at && Date.parse(fresh.expires_at) <= Date.now()) {
        return { status: "expired" };
      }
      return { status: "invalid_code" };
    }

    return {
      status: "redeemed",
      memo: sanitizeEncryptedMemo(updated as EncryptedMemoRecord),
    };
  }

  // Synchronous single-tick read-verify-mutate-write for atomic local-store guarantees
  const store = readLocalStore();
  store.encrypted_memos = store.encrypted_memos ?? [];
  const memo = store.encrypted_memos.find((m) =>
    isHexMemoId ? m.memo_id === lookupVal : m.id === lookupVal
  );
  if (!memo) return { status: "not_found" };
  if (memo.recipient_address !== caller) return { status: "unauthorized" };
  if (memo.code_status === "used") return { status: "already_used" };
  if (memo.expires_at && Date.parse(memo.expires_at) <= nowMs) {
    return { status: "expired" };
  }
  if (
    !memo.access_code_hash ||
    memo.access_code_hash.length !== expectedHash.length ||
    !crypto.timingSafeEqual(
      Buffer.from(memo.access_code_hash, "utf8"),
      Buffer.from(expectedHash, "utf8")
    )
  ) {
    return { status: "invalid_code" };
  }

  memo.code_status = "used";
  memo.redeemed_at = nowIso;
  memo.redeemed_by = caller;
  writeLocalStore(store);

  return {
    status: "redeemed",
    memo: sanitizeEncryptedMemo(memo),
  };
}

export async function recordMemoEscrowSettlement(input: {
  idOrMemoId: string;
  action: "claim" | "refund";
  txHash: string;
  settledAtIso?: string;
}): Promise<PublicEncryptedMemoRecord> {
  const txLower = input.txHash.toLowerCase();
  const settledIso = input.settledAtIso ?? new Date().toISOString();
  const nextStatus: MemoPaymentStatus =
    input.action === "claim" ? "claimed" : "refunded";
  const isHexMemoId = /^0x[a-f0-9]{64}$/.test(input.idOrMemoId.trim().toLowerCase());
  const lookupVal = isHexMemoId
    ? input.idOrMemoId.trim().toLowerCase()
    : input.idOrMemoId.trim();

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const existing = await getEncryptedMemoByIdOrMemoId(input.idOrMemoId);
    if (!existing) throw new Error("Encrypted memo not found.");
    if (
      existing.payment_status === "claimed" ||
      existing.payment_status === "refunded"
    ) {
      if (
        existing.claim_tx_hash === txLower ||
        existing.refund_tx_hash === txLower
      ) {
        return sanitizeEncryptedMemo(existing);
      }
      throw new DuplicatePaymentError(
        `Escrow payment is already ${existing.payment_status}.`
      );
    }

    const updatePayload =
      input.action === "claim"
        ? {
            payment_status: nextStatus,
            claim_tx_hash: txLower,
            payment_settled_at: settledIso,
          }
        : {
            payment_status: nextStatus,
            refund_tx_hash: txLower,
            payment_settled_at: settledIso,
          };

    const { data, error } = await supabase
      .from("encrypted_memos")
      .update(updatePayload)
      .eq(isHexMemoId ? "memo_id" : "id", lookupVal)
      .eq("payment_status", "locked")
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return sanitizeEncryptedMemo(data as EncryptedMemoRecord);
  }

  const store = readLocalStore();
  const memo = (store.encrypted_memos ?? []).find((m) =>
    isHexMemoId ? m.memo_id === lookupVal : m.id === lookupVal
  );
  if (!memo) throw new Error("Encrypted memo not found.");
  if (memo.payment_status === "claimed" || memo.payment_status === "refunded") {
    if (memo.claim_tx_hash === txLower || memo.refund_tx_hash === txLower) {
      return sanitizeEncryptedMemo(memo);
    }
    throw new DuplicatePaymentError(
      `Escrow payment is already ${memo.payment_status}.`
    );
  }

  memo.payment_status = nextStatus;
  if (input.action === "claim") {
    memo.claim_tx_hash = txLower;
  } else {
    memo.refund_tx_hash = txLower;
  }
  memo.payment_settled_at = settledIso;
  writeLocalStore(store);
  return sanitizeEncryptedMemo(memo);
}

export async function listEncryptedMemoEscrowRecords(
  limit = 60
): Promise<PublicEncryptedMemoRecord[]> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("encrypted_memos")
      .select("*")
      .eq("has_payment", true)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return ((data as EncryptedMemoRecord[]) ?? []).map(sanitizeEncryptedMemo);
  }

  const store = readLocalStore();
  return (store.encrypted_memos ?? [])
    .filter((m) => m.has_payment)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
    .map(sanitizeEncryptedMemo);
}

export async function getSharedMemoEscrowContractAddress(): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data } = await supabase
        .from("encrypted_memos")
        .select("contract_address")
        .not("contract_address", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const addr = (data as { contract_address?: string | null } | null)
        ?.contract_address;
      if (addr) return addr.toLowerCase();
    } catch {
      // Column may not exist if 003 migration has not been applied yet
    }
    return null;
  }

  const store = readLocalStore();
  if (store.deployed_memo_escrow_address) {
    return store.deployed_memo_escrow_address.toLowerCase();
  }
  const latestWithContract = (store.encrypted_memos ?? []).find(
    (m) => m.contract_address
  );
  return latestWithContract?.contract_address?.toLowerCase() ?? null;
}

export async function setSharedMemoEscrowContractAddress(
  contractAddress: string
): Promise<void> {
  const normalized = contractAddress.toLowerCase();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    // Contract address is automatically shared via encrypted_memos.contract_address
    return;
  }

  const store = readLocalStore();
  store.deployed_memo_escrow_address = normalized;
  writeLocalStore(store);
}

export async function createPrivateInvoice(input: {
  id?: string;
  creatorAddress: string;
  payerAddress: string | null;
  recipientAddress: string;
  amountWei: string;
  encryptedPayload: string;
  iv: string;
  salt: string;
  publicSummary?: string;
}): Promise<PrivateInvoiceRecord> {
  const payload = {
    creator_address: input.creatorAddress.toLowerCase(),
    payer_address: input.payerAddress?.toLowerCase() ?? null,
    recipient_address: input.recipientAddress.toLowerCase(),
    amount_wei: input.amountWei,
    encrypted_payload: input.encryptedPayload,
    iv: input.iv,
    salt: input.salt,
    public_summary: input.publicSummary?.trim() || "Encrypted Private Invoice",
    status: "pending" as const,
    tx_hash: null,
    paid_by: null,
    block_number: null,
  };

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const rowPayload = input.id ? { id: input.id, ...payload } : payload;
    const { data, error } = await supabase
      .from("private_invoices")
      .upsert(rowPayload, { onConflict: "id", ignoreDuplicates: true })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as PrivateInvoiceRecord;
  }

  const store = readLocalStore();
  store.private_invoices = store.private_invoices ?? [];
  if (input.id) {
    const existing = store.private_invoices.find((i) => i.id === input.id);
    if (existing) return existing;
  }
  const record: PrivateInvoiceRecord = {
    id: input.id ?? crypto.randomUUID(),
    ...payload,
    created_at: new Date().toISOString(),
    settled_at: null,
  };
  store.private_invoices.unshift(record);
  writeLocalStore(store);
  return record;
}

export async function getPrivateInvoiceById(
  id: string
): Promise<PrivateInvoiceRecord | null> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("private_invoices")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as PrivateInvoiceRecord | null) ?? null;
  }

  const store = readLocalStore();
  return (store.private_invoices ?? []).find((inv) => inv.id === id) ?? null;
}

export async function listPrivateInvoicesForAddress(
  address: string
): Promise<PrivateInvoiceRecord[]> {
  const addr = address.toLowerCase();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("private_invoices")
      .select("*")
      .or(
        `creator_address.eq.${addr},recipient_address.eq.${addr},payer_address.eq.${addr}`
      )
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data as PrivateInvoiceRecord[]) ?? [];
  }

  const store = readLocalStore();
  return (store.private_invoices ?? [])
    .filter(
      (inv) =>
        inv.creator_address === addr ||
        inv.recipient_address === addr ||
        inv.payer_address === addr
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function recordPrivateInvoiceSettlement(input: {
  id: string;
  txHash: string;
  fromAddress: string;
  toAddress: string;
  amountWei: string;
  blockNumber: number;
}): Promise<PrivateInvoiceRecord> {
  const txHashLower = input.txHash.toLowerCase();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data: existingRef } = await supabase
      .from("payment_references")
      .select("id")
      .eq("tx_hash", txHashLower)
      .maybeSingle();
    if (existingRef) {
      throw new DuplicatePaymentError(
        "This transaction hash has already been processed."
      );
    }

    const invoice = await getPrivateInvoiceById(input.id);
    if (!invoice) throw new Error("Private invoice not found.");
    if (invoice.status === "paid") {
      throw new DuplicatePaymentError("Private invoice has already been paid.");
    }

    const { error: refErr } = await supabase.from("payment_references").insert({
      reference_type: "private_invoice",
      reference_id: input.id,
      tx_hash: txHashLower,
      from_address: input.fromAddress.toLowerCase(),
      to_address: input.toAddress.toLowerCase(),
      amount_wei: input.amountWei,
      block_number: input.blockNumber,
    });
    if (refErr) {
      throw new DuplicatePaymentError(
        "Duplicate transaction hash rejected by database constraint."
      );
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updErr } = await supabase
      .from("private_invoices")
      .update({
        status: "paid",
        tx_hash: txHashLower,
        paid_by: input.fromAddress.toLowerCase(),
        block_number: input.blockNumber,
        settled_at: nowIso,
      })
      .eq("id", input.id)
      .select("*")
      .single();
    if (updErr) throw new Error(updErr.message);
    return updated as PrivateInvoiceRecord;
  }

  const store = readLocalStore();
  if (store.payment_references.some((r) => r.tx_hash === txHashLower)) {
    throw new DuplicatePaymentError(
      "This transaction hash has already been processed."
    );
  }
  store.private_invoices = store.private_invoices ?? [];
  const invoice = store.private_invoices.find((i) => i.id === input.id);
  if (!invoice) throw new Error("Private invoice not found.");
  if (invoice.status === "paid") {
    throw new DuplicatePaymentError("Private invoice has already been paid.");
  }

  const nowIso = new Date().toISOString();
  store.payment_references.push({
    id: crypto.randomUUID(),
    reference_type: "private_invoice",
    reference_id: input.id,
    tx_hash: txHashLower,
    from_address: input.fromAddress.toLowerCase(),
    to_address: input.toAddress.toLowerCase(),
    amount_wei: input.amountWei,
    block_number: input.blockNumber,
    verified_at: nowIso,
  });

  invoice.status = "paid";
  invoice.tx_hash = txHashLower;
  invoice.paid_by = input.fromAddress.toLowerCase();
  invoice.block_number = input.blockNumber;
  invoice.settled_at = nowIso;
  writeLocalStore(store);
  return invoice;
}

export async function recordStrategyEntry(input: {
  walletAddress: string;
  contractAddress: string;
  strategyId: string | null;
  amountWei: string;
  lockDurationSeconds: number;
  termsSummary: string;
  depositTxHash: string;
  rewardWei: string;
  unlockAtIso: string;
}): Promise<StrategyRecord> {
  const txLower = input.depositTxHash.toLowerCase();
  const payload = {
    wallet_address: input.walletAddress.toLowerCase(),
    contract_address: input.contractAddress.toLowerCase(),
    strategy_id: input.strategyId,
    amount_wei: input.amountWei,
    lock_duration_seconds: input.lockDurationSeconds,
    terms_summary: input.termsSummary,
    status: "active" as const,
    deposit_tx_hash: txLower,
    withdraw_tx_hash: null,
    reward_wei: input.rewardWei,
    unlock_at: input.unlockAtIso,
  };

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("strategy_records")
      .upsert(payload, { onConflict: "deposit_tx_hash" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as StrategyRecord;
  }

  const store = readLocalStore();
  store.strategy_records = store.strategy_records ?? [];
  const existing = store.strategy_records.find(
    (s) => s.deposit_tx_hash === txLower
  );
  if (existing) return existing;

  const record: StrategyRecord = {
    id: crypto.randomUUID(),
    ...payload,
    started_at: new Date().toISOString(),
    withdrawn_at: null,
  };
  store.strategy_records.unshift(record);
  writeLocalStore(store);
  return record;
}

export async function listStrategyRecordsForAddress(
  address: string
): Promise<StrategyRecord[]> {
  const addr = address.toLowerCase();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("strategy_records")
      .select("*")
      .eq("wallet_address", addr)
      .order("started_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data as StrategyRecord[]) ?? [];
  }

  const store = readLocalStore();
  return (store.strategy_records ?? [])
    .filter((s) => s.wallet_address === addr)
    .sort((a, b) => b.started_at.localeCompare(a.started_at));
}

export async function recordGovernanceEntry(input: {
  walletAddress: string;
  contractAddress: string;
  actionType: "vote" | "claim";
  proposalId: string | null;
  support: number | null;
  amountWei: string;
  txHash: string;
  blockNumber: number | null;
}): Promise<GovernanceActivityRecord> {
  const txLower = input.txHash.toLowerCase();
  const payload = {
    wallet_address: input.walletAddress.toLowerCase(),
    contract_address: input.contractAddress.toLowerCase(),
    action_type: input.actionType,
    proposal_id: input.proposalId,
    support: input.support,
    amount_wei: input.amountWei,
    tx_hash: txLower,
    block_number: input.blockNumber,
  };

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("governance_activity")
      .upsert(payload, { onConflict: "tx_hash" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as GovernanceActivityRecord;
  }

  const store = readLocalStore();
  store.governance_activity = store.governance_activity ?? [];
  const existing = store.governance_activity.find(
    (g) => g.tx_hash === txLower
  );
  if (existing) return existing;

  const record: GovernanceActivityRecord = {
    id: crypto.randomUUID(),
    ...payload,
    created_at: new Date().toISOString(),
  };
  store.governance_activity.unshift(record);
  writeLocalStore(store);
  return record;
}

export async function listGovernanceActivityForAddress(
  address: string
): Promise<GovernanceActivityRecord[]> {
  const addr = address.toLowerCase();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("governance_activity")
      .select("*")
      .eq("wallet_address", addr)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data as GovernanceActivityRecord[]) ?? [];
  }

  const store = readLocalStore();
  return (store.governance_activity ?? [])
    .filter((g) => g.wallet_address === addr)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
