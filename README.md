# QMS Pulse

A production Web3 application for the **QMS Testnet** (`Chain ID: 19480`), combining everyday native QMS payments, real-time block intelligence, Group Split bill settlement, and persistent activity tracking.

## Modules

1. **QMS Pay (`/pay`)**
   - **Send QMS**: Address and balance validation, estimated gas preview, MetaMask/Rabby wallet signing, receipt confirmation, and explorer links.
   - **Receive QMS**: Dynamic QR code (`qrcode.react`) and shareable pre-filled payment request links.
   - **Payment Links**: Persistent payment requests backed by Supabase/server verification with duplicate transaction protection.
   - **Group Split**: Equal (exact wei conservation) and custom multi-participant bill splitting, participant tracking, remaining balance calculation, and on-chain `QmsGroupSplit` contract support.
2. **Block Intelligence (`/intelligence`)**
   - Live QMS Testnet head, finalized block height, finality lag, average block time, reward distribution (`miner`, `finalization_proof`, `finalization`, `burnt`), mining difficulty, and historical daily transaction charts from QMS Scan v2 API + QMS Testnet RPC.
   - Honest reporting when optional PoUW problem/solution payloads are not exposed by public endpoints.
3. **Activity Center (`/activity`)**
   - Unified ledger combining verified personal payments, payment requests, Group Split settlements, explorer wallet history, and network events, plus an on-demand transaction receipt verifier.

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
- `NEXT_PUBLIC_GROUP_SPLIT_CONTRACT_ADDRESS=` (optional deployed `QmsGroupSplit` address)

> Note: If Supabase environment variables are omitted during local development, QMS Pulse stores application metadata in `.data/qms-pulse.json` so you can still test persistence across page refreshes locally.

### 3. Apply Supabase Database Migration

Run [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) in your Supabase SQL Editor or via `supabase db push` to create tables, constraints, indexes, and Row Level Security policies.

### 4. Run Development Server

```bash
npm run dev
```

Open `http://localhost:3000`.

## Smart Contract (`contracts/QmsGroupSplit.sol`)

The Group Split registry and settlement contract lives under `contracts/`:

- `contracts/src/QmsGroupSplit.sol` — Multi-party bill creation, exact-share `payShare`, duplicate participant & payment reference protection, creator-only `cancelBill` before payments, and reentrancy guard.
- `contracts/test/QmsGroupSplit.t.sol` — Unit and fuzz tests.
- `contracts/script/DeployQmsGroupSplit.s.sol` — Foundry deployment script.

Run Foundry tests:

```bash
cd contracts
forge test -vv
```

Deploy to QMS Testnet (only when explicitly ready with a funded testnet deployer key):

```bash
cd contracts
forge script script/DeployQmsGroupSplit.s.sol:DeployQmsGroupSplit \
  --rpc-url https://rpc.testnet.qms.finance \
  --broadcast
```

Set the resulting contract address in `NEXT_PUBLIC_GROUP_SPLIT_CONTRACT_ADDRESS`.

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
