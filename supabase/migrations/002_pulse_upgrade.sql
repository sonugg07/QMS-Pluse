-- QMS Pulse Upgrade Schema (Additive Migration)
-- Preserves all existing 001_initial_schema tables and historical records safely.

-- 1. Extend user_preferences with UI theme/settings fields if needed
ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS strategy_alerts BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Encrypted Payment Memos (client-side AES-256-GCM ciphertext only; zero plaintext stored)
CREATE TABLE IF NOT EXISTS public.encrypted_memos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_address TEXT NOT NULL CHECK (sender_address ~ '^0x[a-f0-9]{40}$'),
  recipient_address TEXT NOT NULL CHECK (recipient_address ~ '^0x[a-f0-9]{40}$'),
  tx_hash TEXT UNIQUE CHECK (tx_hash IS NULL OR tx_hash ~ '^0x[a-f0-9]{64}$'),
  algorithm TEXT NOT NULL DEFAULT 'AES-GCM-256',
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  salt TEXT NOT NULL,
  key_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_encrypted_memos_sender ON public.encrypted_memos (sender_address);
CREATE INDEX IF NOT EXISTS idx_encrypted_memos_recipient ON public.encrypted_memos (recipient_address);

-- 3. Private Encrypted Invoices (non-sensitive summary + AES-256-GCM encrypted payload)
CREATE TABLE IF NOT EXISTS public.private_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_address TEXT NOT NULL CHECK (creator_address ~ '^0x[a-f0-9]{40}$'),
  payer_address TEXT CHECK (payer_address IS NULL OR payer_address ~ '^0x[a-f0-9]{40}$'),
  recipient_address TEXT NOT NULL CHECK (recipient_address ~ '^0x[a-f0-9]{40}$'),
  amount_wei TEXT NOT NULL CHECK (amount_wei ~ '^[0-9]+$'),
  encrypted_payload TEXT NOT NULL,
  iv TEXT NOT NULL,
  salt TEXT NOT NULL,
  public_summary TEXT NOT NULL DEFAULT 'Encrypted Private Invoice',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  tx_hash TEXT UNIQUE CHECK (tx_hash IS NULL OR tx_hash ~ '^0x[a-f0-9]{64}$'),
  paid_by TEXT CHECK (paid_by IS NULL OR paid_by ~ '^0x[a-f0-9]{40}$'),
  block_number BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_private_invoices_creator ON public.private_invoices (creator_address);
CREATE INDEX IF NOT EXISTS idx_private_invoices_recipient ON public.private_invoices (recipient_address);
CREATE INDEX IF NOT EXISTS idx_private_invoices_payer ON public.private_invoices (payer_address);

-- 4. Strategy Lab Records (indexed from verified on-chain contract transactions only)
CREATE TABLE IF NOT EXISTS public.strategy_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT NOT NULL CHECK (wallet_address ~ '^0x[a-f0-9]{40}$'),
  contract_address TEXT NOT NULL CHECK (contract_address ~ '^0x[a-f0-9]{40}$'),
  strategy_id TEXT,
  amount_wei TEXT NOT NULL CHECK (amount_wei ~ '^[0-9]+$'),
  lock_duration_seconds INTEGER NOT NULL CHECK (lock_duration_seconds > 0),
  terms_summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'withdrawn', 'cancelled')),
  deposit_tx_hash TEXT NOT NULL UNIQUE CHECK (deposit_tx_hash ~ '^0x[a-f0-9]{64}$'),
  withdraw_tx_hash TEXT UNIQUE CHECK (withdraw_tx_hash IS NULL OR withdraw_tx_hash ~ '^0x[a-f0-9]{64}$'),
  reward_wei TEXT NOT NULL DEFAULT '0' CHECK (reward_wei ~ '^[0-9]+$'),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unlock_at TIMESTAMPTZ NOT NULL,
  withdrawn_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_strategy_records_wallet ON public.strategy_records (wallet_address);

-- 5. Governance & Participation Reward Activity (indexed from verified on-chain txs only)
CREATE TABLE IF NOT EXISTS public.governance_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT NOT NULL CHECK (wallet_address ~ '^0x[a-f0-9]{40}$'),
  contract_address TEXT NOT NULL CHECK (contract_address ~ '^0x[a-f0-9]{40}$'),
  action_type TEXT NOT NULL CHECK (action_type IN ('vote', 'claim')),
  proposal_id TEXT,
  support INTEGER,
  amount_wei TEXT NOT NULL DEFAULT '0' CHECK (amount_wei ~ '^[0-9]+$'),
  tx_hash TEXT NOT NULL UNIQUE CHECK (tx_hash ~ '^0x[a-f0-9]{64}$'),
  block_number BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_governance_activity_wallet ON public.governance_activity (wallet_address);

-- 6. Safely expand verified_transactions categories while keeping historical categories valid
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
      'reward_claim'
    )
  );

-- 7. Enable Row Level Security on new tables
ALTER TABLE public.encrypted_memos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategy_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.governance_activity ENABLE ROW LEVEL SECURITY;

-- Public read is intentionally withheld on encrypted_memos and private_invoices;
-- server routes using service role enforce wallet authorization checks before returning ciphertext.
CREATE POLICY "Authenticated wallet read own memos"
  ON public.encrypted_memos FOR SELECT
  USING (
    sender_address = lower(coalesce(auth.jwt() ->> 'wallet_address', ''))
    OR recipient_address = lower(coalesce(auth.jwt() ->> 'wallet_address', ''))
  );

CREATE POLICY "Authenticated wallet read own invoices"
  ON public.private_invoices FOR SELECT
  USING (
    creator_address = lower(coalesce(auth.jwt() ->> 'wallet_address', ''))
    OR recipient_address = lower(coalesce(auth.jwt() ->> 'wallet_address', ''))
    OR payer_address = lower(coalesce(auth.jwt() ->> 'wallet_address', ''))
  );

CREATE POLICY "Authenticated wallet read own strategies"
  ON public.strategy_records FOR SELECT
  USING (wallet_address = lower(coalesce(auth.jwt() ->> 'wallet_address', '')));

CREATE POLICY "Authenticated wallet read own governance activity"
  ON public.governance_activity FOR SELECT
  USING (wallet_address = lower(coalesce(auth.jwt() ->> 'wallet_address', '')));
