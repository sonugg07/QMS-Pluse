-- QMS Pulse Initial Database Schema & Row Level Security
-- Target: PostgreSQL / Supabase

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User profiles linked to EVM wallet addresses (lowercase normalized)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  wallet_address TEXT PRIMARY KEY CHECK (wallet_address ~ '^0x[a-f0-9]{40}$'),
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Single-use nonces for wallet-signature authentication with replay protection
CREATE TABLE IF NOT EXISTS public.auth_nonces (
  nonce TEXT PRIMARY KEY,
  wallet_address TEXT NOT NULL CHECK (wallet_address ~ '^0x[a-f0-9]{40}$'),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_nonces_wallet ON public.auth_nonces (wallet_address);
CREATE INDEX IF NOT EXISTS idx_auth_nonces_expires ON public.auth_nonces (expires_at);

-- 3. User preferences
CREATE TABLE IF NOT EXISTS public.user_preferences (
  wallet_address TEXT PRIMARY KEY REFERENCES public.user_profiles(wallet_address) ON DELETE CASCADE,
  backup_rpc_url TEXT,
  compact_addresses BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Payment requests (Payment Links)
CREATE TABLE IF NOT EXISTS public.payment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_address TEXT NOT NULL CHECK (creator_address ~ '^0x[a-f0-9]{40}$'),
  recipient_address TEXT NOT NULL CHECK (recipient_address ~ '^0x[a-f0-9]{40}$'),
  amount_wei TEXT NOT NULL CHECK (amount_wei ~ '^[0-9]+$'),
  received_wei TEXT NOT NULL DEFAULT '0' CHECK (received_wei ~ '^[0-9]+$'),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'cancelled')),
  tx_hash TEXT UNIQUE CHECK (tx_hash IS NULL OR tx_hash ~ '^0x[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payment_requests_creator ON public.payment_requests (creator_address);
CREATE INDEX IF NOT EXISTS idx_payment_requests_recipient ON public.payment_requests (recipient_address);
CREATE INDEX IF NOT EXISTS idx_payment_requests_status ON public.payment_requests (status);

-- 5. Group bills (Group Split)
CREATE TABLE IF NOT EXISTS public.group_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  onchain_bill_id TEXT,
  contract_address TEXT CHECK (contract_address IS NULL OR contract_address ~ '^0x[a-f0-9]{40}$'),
  creator_address TEXT NOT NULL CHECK (creator_address ~ '^0x[a-f0-9]{40}$'),
  recipient_address TEXT NOT NULL CHECK (recipient_address ~ '^0x[a-f0-9]{40}$'),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description TEXT NOT NULL DEFAULT '',
  split_mode TEXT NOT NULL CHECK (split_mode IN ('equal', 'custom')),
  total_amount_wei TEXT NOT NULL CHECK (total_amount_wei ~ '^[0-9]+$'),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partial', 'settled', 'cancelled')),
  creation_tx_hash TEXT UNIQUE CHECK (creation_tx_hash IS NULL OR creation_tx_hash ~ '^0x[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_group_bills_creator ON public.group_bills (creator_address);
CREATE INDEX IF NOT EXISTS idx_group_bills_recipient ON public.group_bills (recipient_address);

-- 6. Group split participants
CREATE TABLE IF NOT EXISTS public.group_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.group_bills(id) ON DELETE CASCADE,
  participant_address TEXT NOT NULL CHECK (participant_address ~ '^0x[a-f0-9]{40}$'),
  share_wei TEXT NOT NULL CHECK (share_wei ~ '^[0-9]+$'),
  paid_wei TEXT NOT NULL DEFAULT '0' CHECK (paid_wei ~ '^[0-9]+$'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  tx_hash TEXT UNIQUE CHECK (tx_hash IS NULL OR tx_hash ~ '^0x[a-f0-9]{64}$'),
  paid_at TIMESTAMPTZ,
  UNIQUE (bill_id, participant_address)
);

CREATE INDEX IF NOT EXISTS idx_group_participants_bill ON public.group_participants (bill_id);
CREATE INDEX IF NOT EXISTS idx_group_participants_addr ON public.group_participants (participant_address);

-- 7. Payment references (links tx hashes to payment requests or group split shares without duplicates)
CREATE TABLE IF NOT EXISTS public.payment_references (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_type TEXT NOT NULL CHECK (reference_type IN ('payment_request', 'group_split', 'direct_transfer')),
  reference_id TEXT NOT NULL,
  tx_hash TEXT NOT NULL UNIQUE CHECK (tx_hash ~ '^0x[a-f0-9]{64}$'),
  from_address TEXT NOT NULL CHECK (from_address ~ '^0x[a-f0-9]{40}$'),
  to_address TEXT NOT NULL CHECK (to_address ~ '^0x[a-f0-9]{40}$'),
  amount_wei TEXT NOT NULL CHECK (amount_wei ~ '^[0-9]+$'),
  block_number BIGINT NOT NULL CHECK (block_number >= 0),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_references_ref ON public.payment_references (reference_type, reference_id);

-- 8. Verified on-chain transactions ledger
CREATE TABLE IF NOT EXISTS public.verified_transactions (
  tx_hash TEXT PRIMARY KEY CHECK (tx_hash ~ '^0x[a-f0-9]{64}$'),
  chain_id INTEGER NOT NULL DEFAULT 19480,
  from_address TEXT NOT NULL CHECK (from_address ~ '^0x[a-f0-9]{40}$'),
  to_address TEXT CHECK (to_address IS NULL OR to_address ~ '^0x[a-f0-9]{40}$'),
  amount_wei TEXT NOT NULL CHECK (amount_wei ~ '^[0-9]+$'),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'failed')),
  block_number BIGINT,
  confirmations INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL CHECK (category IN ('send', 'receive', 'payment_request', 'group_split')),
  reference_id TEXT,
  note TEXT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verified_tx_from ON public.verified_transactions (from_address);
CREATE INDEX IF NOT EXISTS idx_verified_tx_to ON public.verified_transactions (to_address);
CREATE INDEX IF NOT EXISTS idx_verified_tx_verified_at ON public.verified_transactions (verified_at DESC);

-- Enable Row Level Security on all application tables
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verified_transactions ENABLE ROW LEVEL SECURITY;

-- RLS Policies:
-- Public read-only access for shareable payment requests & group bills (non-secret metadata)
-- All writes and sensitive tables (auth_nonces, preferences) are enforced strictly through
-- authenticated server routes using the service role after wallet-signature verification.
CREATE POLICY "Public read payment requests"
  ON public.payment_requests FOR SELECT
  USING (true);

CREATE POLICY "Public read group bills"
  ON public.group_bills FOR SELECT
  USING (true);

CREATE POLICY "Public read group participants"
  ON public.group_participants FOR SELECT
  USING (true);

CREATE POLICY "Authenticated wallet read own profile"
  ON public.user_profiles FOR SELECT
  USING (wallet_address = lower(coalesce(auth.jwt() ->> 'wallet_address', '')));

CREATE POLICY "Authenticated wallet read own preferences"
  ON public.user_preferences FOR SELECT
  USING (wallet_address = lower(coalesce(auth.jwt() ->> 'wallet_address', '')));
