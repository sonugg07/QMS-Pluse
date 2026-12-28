-- QMS Pulse Encrypted Memo + Multi-Token Payment Escrow Upgrade (Additive Migration)
-- Preserves all existing 001 & 002 tables and historical records safely.

ALTER TABLE public.encrypted_memos
  ADD COLUMN IF NOT EXISTS memo_id TEXT UNIQUE CHECK (memo_id IS NULL OR memo_id ~ '^0x[a-f0-9]{64}$'),
  ADD COLUMN IF NOT EXISTS contract_address TEXT CHECK (contract_address IS NULL OR contract_address ~ '^0x[a-f0-9]{40}$'),
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS access_code_hash TEXT,
  ADD COLUMN IF NOT EXISTS code_status TEXT NOT NULL DEFAULT 'unused' CHECK (code_status IN ('unused', 'used', 'expired')),
  ADD COLUMN IF NOT EXISTS redeemed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS redeemed_by TEXT CHECK (redeemed_by IS NULL OR redeemed_by ~ '^0x[a-f0-9]{40}$'),
  ADD COLUMN IF NOT EXISTS has_payment BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS payment_token TEXT CHECK (payment_token IS NULL OR payment_token ~ '^0x[a-f0-9]{40}$'),
  ADD COLUMN IF NOT EXISTS payment_symbol TEXT,
  ADD COLUMN IF NOT EXISTS payment_name TEXT,
  ADD COLUMN IF NOT EXISTS payment_decimals INTEGER,
  ADD COLUMN IF NOT EXISTS payment_amount_wei TEXT CHECK (payment_amount_wei IS NULL OR payment_amount_wei ~ '^[0-9]+$'),
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'none' CHECK (payment_status IN ('none', 'locked', 'claimed', 'expired', 'refunded')),
  ADD COLUMN IF NOT EXISTS claim_tx_hash TEXT UNIQUE CHECK (claim_tx_hash IS NULL OR claim_tx_hash ~ '^0x[a-f0-9]{64}$'),
  ADD COLUMN IF NOT EXISTS refund_tx_hash TEXT UNIQUE CHECK (refund_tx_hash IS NULL OR refund_tx_hash ~ '^0x[a-f0-9]{64}$'),
  ADD COLUMN IF NOT EXISTS payment_settled_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_encrypted_memos_memo_id ON public.encrypted_memos (memo_id);
CREATE INDEX IF NOT EXISTS idx_encrypted_memos_code_status ON public.encrypted_memos (code_status);
CREATE INDEX IF NOT EXISTS idx_encrypted_memos_payment_status ON public.encrypted_memos (payment_status);
CREATE INDEX IF NOT EXISTS idx_encrypted_memos_expires_at ON public.encrypted_memos (expires_at);

-- Safely expand verified_transactions categories for memo & escrow lifecycle events
ALTER TABLE public.verified_transactions
  DROP CONSTRAINT IF EXISTS verified_transactions_category_check;

ALTER TABLE public.verified_transactions
  ADD CONSTRAINT verified_transactions_category_check
  CHECK (
    category IN (
      'send',
      'receive',
      'payment_request',
      'group_split',
      'private_invoice',
      'strategy_deposit',
      'strategy_withdraw',
      'governance_vote',
      'reward_claim',
      'memo_create',
      'memo_claim',
      'memo_refund'
    )
  );
