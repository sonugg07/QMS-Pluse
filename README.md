# QMS Pulse

A production Web3 application for the **QMS Testnet** (`Chain ID: 19480`), combining native QMS payments, client-side payment privacy (encrypted memos & private invoices), Strategy Lab vaults, Governance & Rewards, real-time Block Intelligence, and persistent activity tracking.

## Modules

1. **Overview (`/dashboard`)**: Live QMS Testnet telemetry, wallet balance, on-chain throughput chart, quick QMS send, and live block feed.
2. **QMS Pay (`/pay`)**
   - **Send QMS**: Address and balance validation, estimated gas preview, MetaMask/Rabby wallet signing, optional off-chain AES-256-GCM encrypted memo, and on-chain finality status inspection.
   - **Receive QMS**: Receiving wallet address, live balance, and explorer/faucet links.
   - **Encrypted Memo**: Web Crypto AES-256-GCM (`PBKDF2-SHA256`) memo encryption & recipient decryption stored off-chain.
   - **Private Invoices**: Encrypted invoice descriptions shared via `#key=` URL fragments, settled directly on-chain with duplicate transaction protection.
3. **Strategy Lab (`/strategy`)**: Time-locked QMS strategies backed by `contracts/src/QmsStrategyVault.sol` with explicit on-chain deployment verification.
4. **Governance & Rewards (`/governance`)**: Snapshot-checked community proposals and treasury-funded participation rewards backed by `contracts/src/QmsGovernanceRewards.sol`.
5. **Block Intelligence (`/intelligence`)**: Live QMS Testnet head, finalized block height, finality lag, average block time, reward distribution, mining difficulty, and historical daily transaction charts.
6. **Activity Center (`/activity`)**: Unified ledger of QMS payments, private invoices, strategy locks, governance votes/claims, and network events, plus an on-demand transaction receipt & finality verifier.
7. **Settings (`/settings`)**: Wallet authentication status, backup HTTPS RPC configuration, and synced preferences.

## Tech Stack

- **Frontend**: Next.js 15 (App Router), TypeScript (strict), Tailwind CSS, Radix UI / shadcn-style components, Recharts, `qrcode.react`
- **Web3**: `wagmi`, `viem`, `@tanstack/react-query`
- **Smart Contracts**: Solidity `^0.8.24`, Foundry (`forge`)
- **Database & Auth**: Supabase PostgreSQL with Row Level Security (`supabase/migrations/001_initial_schema.sql`), EIP-191 wallet signature authentication with single-use nonces and HMAC session cookies

## QMS Testnet Configuration

Centralized in [`src/config/network.ts`](src/config/network.ts):

- **Network Name**: QMS Testnet
- **Chain ID**: `19480` (`0x4c18`)
- **Primary RPC**: `https://rpc.testnet.qms.finance`
- **Explorer**: `https://testnet.qmsscan.io`
- **Native Currency**: `QMS` (18 decimals)

## Setup & Local Development

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

- `NEXT_PUBLIC_QMS_CHAIN_ID=19480`
- `NEXT_PUBLIC_QMS_RPC_URL=https://rpc.testnet.qms.finance`
- `NEXT_PUBLIC_QMS_BACKUP_RPC_URL=` (optional failover RPC URL; also configurable in-app)
- `NEXT_PUBLIC_QMS_EXPLORER_URL=https://testnet.qmsscan.io`
- `NEXT_PUBLIC_SUPABASE_URL=` (your Supabase project URL)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY=` (public anon key)
- `SUPABASE_SERVICE_ROLE_KEY=` (server-only secret; never exposed to client)
- `QMS_SESSION_SECRET=` (random 32+ char secret for HMAC session cookies)
- `NEXT_PUBLIC_STRATEGY_CONTRACT_ADDRESS=` (optional deployed `QmsStrategyVault` address)
- `NEXT_PUBLIC_GOVERNANCE_CONTRACT_ADDRESS=` (optional deployed `QmsGovernanceRewards` address)

> Note: If Supabase environment variables are omitted during local development, QMS Pulse stores application metadata in `.data/qms-pulse.json` so you can still test persistence across page refreshes locally.

### 3. Apply Supabase Database Migration

Run [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) followed by [`supabase/migrations/002_pulse_upgrade.sql`](supabase/migrations/002_pulse_upgrade.sql) in your Supabase SQL Editor or via `supabase db push` to create tables, constraints, indexes, and Row Level Security policies while preserving historical data.

### 4. Run Development Server

```bash
npm run dev
```

Open `http://localhost:3000`.

## Smart Contracts (`contracts/src/`)

The active QMS Pulse contracts live under `contracts/src/`:

- `contracts/src/QmsStrategyVault.sol` — Time-locked QMS strategies (`createStrategy`, `withdrawStrategy`, `fundRewardPool`, `setRewardCapBps`).
- `contracts/src/QmsGovernanceRewards.sol` — Snapshot-staked community governance and pre-funded participation rewards (`depositVotingStake`, `createProposal`, `castVote`, `fundRewardBudget`, `allocateParticipationReward`, `claimReward`).
- `contracts/src/QmsGroupSplit.sol` — Legacy group-split contract kept for historical reference (`contracts/test/QmsGroupSplit.t.sol`).

Compile contract bytecode and TypeScript ABI/artifacts via `solc`:

```bash
node scripts/compile-contracts.mjs
```

Deploy `QmsStrategyVault` & `QmsGovernanceRewards` to QMS Testnet (either directly in-app on `/strategy` and `/governance` using your connected MetaMask/Rabby wallet, or via CLI with a funded testnet key):

```bash
DEPLOYER_PRIVATE_KEY=0x... node scripts/deploy-contracts.mjs
```

Set the resulting contract addresses in `NEXT_PUBLIC_STRATEGY_CONTRACT_ADDRESS` and `NEXT_PUBLIC_GOVERNANCE_CONTRACT_ADDRESS`.

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
