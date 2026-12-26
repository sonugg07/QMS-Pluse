export type FeatureGuideId =
  | "dashboard"
  | "pay"
  | "quantum-privacy"
  | "strategy"
  | "governance"
  | "intelligence"
  | "activity";

export interface FeatureFaqItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export interface FeatureGuideItem {
  readonly id: FeatureGuideId;
  readonly title: string;
  readonly badge: string;
  readonly summary: string;
  readonly routeHref: string;
  readonly routeLabel: string;
  readonly whatItDoes: string;
  readonly whyYouNeedIt: string;
  readonly steps: readonly string[];
  readonly featureFaqs: readonly FeatureFaqItem[];
}

export interface GeneralFaqItem {
  readonly id: string;
  readonly category: string;
  readonly question: string;
  readonly answer: string;
}

export const FEATURE_GUIDES: readonly FeatureGuideItem[] = [
  {
    id: "pay",
    title: "QMS Pay",
    badge: "Native Payments · /pay",
    summary:
      "Send and receive native testnet QMS, track finality status, attach encrypted memos, and settle private invoices.",
    routeHref: "/pay",
    routeLabel: "Open QMS Pay",
    whatItDoes:
      "QMS Pay handles native QMS transfers on QMS Testnet (Chain ID 19480) through four focused tabs inside /pay: Send QMS (with address, balance, and gas fee validation plus transaction preview), Receive (showing your connected receiving address, live balance, QMS Scan link, and testnet faucet shortcut), Encrypted Memo, and Private Invoices.",
    whyYouNeedIt:
      "Every payment shows live gas estimates before signing, tracks real pending/confirmed/finalized status against QMS Testnet RPC and QMS Scan, and verifies receipts before recording them in your Activity Center.",
    steps: [
      "Connect MetaMask, Rabby, or another injected EVM wallet and make sure your network is switched to QMS Testnet (Chain ID 19480).",
      "Open the Send QMS tab, enter a valid 0x recipient address and QMS amount (or click Use Max to reserve estimated gas), and optionally turn on Attach Encrypted Payment Memo.",
      "Click Review Transfer to inspect sender, recipient, amount, and estimated fee, then click Confirm & Send QMS and approve the transaction in your wallet.",
      "Once confirmed, inspect the Transaction Status & Finality card or jump to QMS Scan. To receive QMS, switch to the Receive tab to copy your wallet address or open the Testnet Faucet.",
    ],
    featureFaqs: [
      {
        id: "pay-gas-validation",
        question: "Why does QMS Pay show a Transaction Preview before sending?",
        answer:
          "The preview checks your recipient format, live balance, and estimated network gas fee ahead of wallet signing so you can verify exact amounts and prevent accidental failed transfers.",
      },
      {
        id: "pay-finality",
        question: "What does the Finality badge after sending mean?",
        answer:
          "After your wallet submits a transaction, QMS Pulse queries /api/payments/verify against QMS Testnet RPC to check block inclusion, confirmation count, and whether the block has reached the network finalized head.",
      },
    ],
  },
  {
    id: "quantum-privacy",
    title: "Quantum + Privacy (Inside QMS Pay)",
    badge: "Inside QMS Pay · No Separate Route",
    summary:
      "Client-side AES-256-GCM encryption for private payment memos and invoices, paired with honest network finality verification.",
    routeHref: "/pay?tab=memo",
    routeLabel: "Open Privacy Tabs in QMS Pay",
    whatItDoes:
      "Privacy and finality controls live directly inside QMS Pay across three places: the optional Attach Encrypted Payment Memo toggle in Send QMS, the Encrypted Memo tab, and the Private Invoices tab. Sensitive notes and invoice descriptions are encrypted locally in your browser with Web Crypto AES-256-GCM (PBKDF2-SHA256, 120,000 iterations) before any off-chain save, keeping public on-chain calldata clean.",
    whyYouNeedIt:
      "Public blockchains expose transaction metadata permanently. Encrypting memos and invoice details client-side ensures only the authorized sender and recipient holding the shared passphrase can read them—while honest finality notices clarify the difference between RPC block finality and wallet signature cryptography.",
    steps: [
      "Inside QMS Pay -> Encrypted Memo (or the memo toggle in Send QMS), enter the recipient address, optional linked tx hash, your confidential note, and a shared passphrase (or click Generate Secret).",
      "Click Encrypt & Store Memo. Only AES-GCM ciphertext, random IV, and salt are stored off-chain; your passphrase never leaves your browser.",
      "Share the passphrase privately with the recipient so they can paste it under Your Encrypted Memos and click Decrypt.",
      "For billing, open QMS Pay -> Private Invoices to encrypt invoice details into a shareable URL containing the decryption key strictly inside the #key= URL hash fragment. Payers can decrypt details in-browser and settle with native QMS.",
    ],
    featureFaqs: [
      {
        id: "qp-quantum-claim",
        question: "Are standard wallet signatures labeled as quantum-proof?",
        answer:
          "No. QMS Pulse displays real QMS Testnet RPC finality status (confirming vs finalized blocks) and finalization reward metadata when provided by the explorer, while clearly noting that standard EVM wallet signatures use ECDSA and are not claimed as post-quantum proofs.",
      },
      {
        id: "qp-lost-passphrase",
        question: "Can QMS Pulse recover a lost memo or invoice passphrase?",
        answer:
          "No. Encryption keys and passphrases are bound to sender and recipient addresses strictly in your browser and are never transmitted to or stored on backend servers.",
      },
    ],
  },
  {
    id: "strategy",
    title: "Strategy Lab",
    badge: "Time-Lock Vault · /strategy",
    summary:
      "Review transparent QMS lock terms, deploy or connect a verified Strategy Vault contract, and track time-locked deposits.",
    routeHref: "/strategy",
    routeLabel: "Open Strategy Lab",
    whatItDoes:
      "Strategy Lab interacts with the QmsStrategyVault smart contract on QMS Testnet. Users can lock testnet QMS for 7, 30, or 90 days, inspect exact unlock dates, verify the on-chain reward pool budget, fund the reward pool, and withdraw unlocked principal plus any funded reward after maturity.",
    whyYouNeedIt:
      "Instead of trusting simulated APY numbers, every term—lock duration, unlock timestamp, and pre-funded rewardPoolBalance—is read directly from verified on-chain bytecode. When no contract is deployed yet, Strategy Lab displays an honest Contract Not Deployed state and provides 1-click MetaMask/Rabby deployment or address verification.",
    steps: [
      "Check the status badge at the top of /strategy. If it reads Contract Not Deployed, connect your wallet on Chain 19480 and either deploy QmsStrategyVault directly from the amber deployment card or verify an existing deployed 0x contract address.",
      "Under Create QMS Lock Strategy, enter the Lock Amount (QMS), pick a 7 Days, 30 Days, or 90 Days lock preset, and edit the Strategy Terms Note if needed.",
      "Inspect the Strategy Terms Summary (unlock date, withdrawal rule, funded reward pool, and contract reward preview), click Review Terms & Lock QMS, and confirm the on-chain deposit in your wallet.",
      "Track active locks below and withdraw after the unlock timestamp passes. Anyone can also contribute QMS to the reward pool under Contract & Risk Boundary.",
    ],
    featureFaqs: [
      {
        id: "strategy-not-deployed",
        question: "Why does Strategy Lab say Contract Not Deployed?",
        answer:
          "QMS Pulse never simulates fake deposits or APYs. Until a QmsStrategyVault contract address is configured globally or deployed/verified via your wallet on Chain 19480, deposits remain safely disabled.",
      },
      {
        id: "strategy-rewards-source",
        question: "Are strategy rewards guaranteed?",
        answer:
          "No. Rewards have no guaranteed yield and are strictly capped by the actual QMS balance funded into the on-chain reward pool.",
      },
    ],
  },
  {
    id: "governance",
    title: "Governance & Rewards",
    badge: "Snapshot Voting · /governance",
    summary:
      "Stake snapshot voting power, vote on on-chain proposals without duplicates, and claim funded participation rewards.",
    routeHref: "/governance",
    routeLabel: "Open Governance & Rewards",
    whatItDoes:
      "Governance & Rewards connects directly to the QmsGovernanceRewards contract on QMS Testnet. Participants lock QMS via depositVotingStake for checkpoint-verified voting power, vote For, Against, or Abstain on active proposals, fund the reward pool budget, and claim allocated rewards. Contract admins also see controls to publish proposals and allocate participation rewards.",
    whyYouNeedIt:
      "Snapshot-verified voting prevents last-minute token transfers from swaying outcomes, contract checks block duplicate votes, and rewards come strictly from a pre-funded QMS pool rather than unlimited minting.",
    steps: [
      "Open /governance and confirm whether a governance contract is active. If not deployed yet, connect your wallet and deploy QmsGovernanceRewards (which makes your address admin) or verify an existing deployed 0x address.",
      "In the Snapshot Voting Power card, enter a QMS amount and click Stake so you hold checkpoint-recorded voting power before proposals close.",
      "Under Community Proposals, review each proposal's title, description, voting window, and vote tallies, then select For, Against, or Abstain and approve in your wallet.",
      "To incentivize participation, anyone can fund the reward budget and contract admins can allocate rewards to eligible addresses. Eligible users click Claim Rewards to transfer their allocation on-chain.",
    ],
    featureFaqs: [
      {
        id: "gov-admin-panels",
        question: "Who can publish proposals and allocate participation rewards?",
        answer:
          "Only the contract admin address (the wallet that deployed QmsGovernanceRewards) sees the Admin panels to create new proposals and allocate rewards from the pre-funded pool.",
      },
      {
        id: "gov-duplicate-vote",
        question: "Can I change or repeat my vote on the same proposal?",
        answer:
          "No. The smart contract records whether your wallet has already voted on each proposal ID and prevents duplicate votes on-chain.",
      },
    ],
  },
  {
    id: "intelligence",
    title: "Block Intelligence",
    badge: "Live Telemetry · /intelligence",
    summary:
      "Monitor live QMS Testnet blocks, finality lag, mining difficulty, reward distribution, and daily transaction charts.",
    routeHref: "/intelligence",
    routeLabel: "Open Block Intelligence",
    whatItDoes:
      "Block Intelligence combines direct QMS Testnet WebSocket/HTTPS RPC head checks with QMS Scan v2 explorer data. It displays Latest Block Height, RPC source and latency, Finality Analytics (finalized height and block lag), Latest Block Reward, Mining Difficulty, Recharts visualizations, and a clickable Latest Blocks table with a Block & Useful-Work Inspector.",
    whyYouNeedIt:
      "Participants, builders, and testnet operators can verify network health, check reward breakdowns (Miner, Finalization Proof, Finalization, and Burnt shares), and inspect exact block latency without relying on placeholder numbers.",
    steps: [
      "Visit /intelligence for automatic 20-second telemetry updates, or click Refresh anytime to trigger an immediate RPC and explorer sync.",
      "Read the four summary cards at the top for current block height, finality lag, latest block reward, and mining difficulty.",
      "Scroll through the charts to inspect Block Rewards, Difficulty History, and Daily Transaction Activity.",
      "Click any row in the Latest Blocks table to load that block in the Inspector panel on the right—showing validator/miner, nonce, gas used percentage, and reward breakdown—or click the block number to open it on QMS Scan.",
    ],
    featureFaqs: [
      {
        id: "intel-useful-work",
        question: "Why does the Useful-Work section explain missing solution files?",
        answer:
          "Public QMS Testnet eth_* RPC and QMS Scan v2 endpoints publish block difficulty, nonce, miner, and finalization-proof reward fields, but do not expose external useful-work problem payloads or winning solution artifacts—so QMS Pulse discloses that limit honestly.",
      },
      {
        id: "intel-rpc-failover",
        question: "What happens if the WebSocket stream disconnects?",
        answer:
          "QMS Pulse falls back automatically to HTTPS RPC polling and, if configured in Settings, your custom backup HTTPS RPC endpoint.",
      },
    ],
  },
  {
    id: "activity",
    title: "Activity Center",
    badge: "Unified History · /activity",
    summary:
      "Search, filter, and manually verify every payment, private invoice, lock strategy, governance action, and network event.",
    routeHref: "/activity",
    routeLabel: "Open Activity Center",
    whatItDoes:
      "Activity Center merges your persistent application records (Supabase with Row Level Security or local fallback storage) with live QMS Scan explorer transactions. You can filter by All Activity, QMS Payments, Private Invoices, Strategy Lab, Governance & Rewards, or Network Events, search by tx hash or address, and verify any 0x transaction hash on demand.",
    whyYouNeedIt:
      "Your records survive page refreshes and wallet reconnections across sessions, while explicit badges—On-Chain Verified, Encrypted Invoice, and Legacy Record—make it clear which entries are settled on-chain versus stored as off-chain metadata.",
    steps: [
      "Open /activity (or use the top search bar from anywhere in the app) and connect your wallet to load records tied to your address alongside recent QMS Testnet transactions.",
      "Use the category filter tabs and text search box to narrow down payments, encrypted invoices, strategy actions, or governance events.",
      "Need to verify an external transfer? Paste a 66-character 0x transaction hash into Verify QMS Transaction Receipt and click Verify Receipt to confirm it against QMS Testnet RPC.",
      "Click View on QMS Scan on any row with a tx hash to open the full explorer receipt, or open linked Invoices directly inside QMS Pay.",
    ],
    featureFaqs: [
      {
        id: "activity-persistence",
        question: "Will my activity disappear if I refresh or switch browsers?",
        answer:
          "Verified on-chain transactions remain on QMS Scan, and application records linked to your wallet address persist in the configured database across refreshes and reconnections (subject to QMS Testnet operator resets).",
      },
      {
        id: "activity-provenance",
        question: "What is the difference between On-Chain Verified and Encrypted Invoice badges?",
        answer:
          "On-Chain Verified means QMS Pulse confirmed a real receipt on QMS Testnet RPC, while Encrypted Invoice labels off-chain ciphertext invoice metadata linked to your wallet.",
      },
    ],
  },
  {
    id: "dashboard",
    title: "Dashboard Overview",
    badge: "Workspace Hub · /dashboard",
    summary:
      "Your command center showing live QMS balance, network throughput charts, Quick Send QMS, telemetry cards, and recent blocks.",
    routeHref: "/dashboard",
    routeLabel: "Open Overview",
    whatItDoes:
      "The Overview page (/dashboard) brings your wallet balance, gas price, On-Chain Throughput chart (switchable between Daily Txs and Recent Blocks), Quick Send QMS form, four live telemetry cards (Network Status, Latest Block Height, Transaction Activity, Finality Status), and the Live Block Feed together in one view.",
    whyYouNeedIt:
      "You can verify RPC connection health, check testnet QMS balance, start a transfer in seconds, or jump directly to Invoices, Encrypted Memo, Strategy Lab, Governance voting, the Testnet Faucet, and Block Intelligence from one screen.",
    steps: [
      "Open /dashboard via Launch App or Overview in the sidebar.",
      "Check the top bar and header chips for your live QMS Testnet balance, current gas price, and WebSocket/HTTPS RPC sync badge, or click Refresh to force a sync.",
      "Use the Quick Send QMS card to type an amount and 0x recipient address and click Review & Send QMS (which takes you straight into QMS Pay pre-filled), or use the bottom shortcuts for Memo, Strategy, and Vote.",
      "Monitor live blocks in the Live Block Feed card or click Get Test QMS to open the official faucet when you need testnet tokens.",
    ],
    featureFaqs: [
      {
        id: "dash-quick-send",
        question: "Does Quick Send QMS submit a transaction immediately?",
        answer:
          "No. Submitting Quick Send QMS opens QMS Pay (/pay) with your recipient and amount pre-filled so you can review gas fees, attach an optional encrypted memo, and confirm safely in your wallet.",
      },
      {
        id: "dash-auth-settings",
        question: "How do I set a backup RPC or sign in across devices?",
        answer:
          "Visit Settings (/settings) to verify wallet ownership via signed nonce authentication (no gas fee) and save a custom https:// backup RPC endpoint for automatic failover.",
      },
    ],
  },
] as const;

export const GENERAL_FAQS: readonly GeneralFaqItem[] = [
  {
    id: "what-is-qms-pulse",
    category: "Basics",
    question: "What is QMS Pulse?",
    answer:
      "QMS Pulse is a Web3 workspace built for QMS Testnet participants. It combines native QMS payments with client-side encrypted memos and private invoices (QMS Pay), on-chain time-lock vaults (Strategy Lab), snapshot-staked voting and funded rewards (Governance & Rewards), live blockchain analytics (Block Intelligence), and unified history tracking (Activity Center).",
  },
  {
    id: "what-is-qms-network",
    category: "Basics",
    question: "What is QMS Network?",
    answer:
      "QMS Network is the underlying EVM-compatible blockchain ecosystem. QMS Pulse connects specifically to QMS Testnet (Chain ID 19480, native currency QMS) via its official HTTPS RPC (https://rpc.testnet.qms.finance), WebSocket stream (wss://rpc.testnet.qms.finance), QMS Scan explorer (https://testnet.qmsscan.io), and testnet faucet.",
  },
  {
    id: "how-to-get-started",
    category: "Getting Started",
    question: "How do I get started?",
    answer:
      "Click Launch App to open the Dashboard Overview, click Connect Wallet to connect MetaMask, Rabby, or another EVM browser wallet, and approve switching to QMS Testnet (Chain ID 19480). If your balance is zero, click Get Test QMS in the top bar or Dashboard to request testnet QMS from the official faucet, then try QMS Pay, Strategy Lab, or Governance.",
  },
  {
    id: "need-wallet",
    category: "Getting Started",
    question: "Do I need to connect a wallet?",
    answer:
      "You can browse the Landing Page, Overview telemetry, Block Intelligence, and public network events without connecting a wallet. Connecting an EVM wallet on Chain 19480 is required to view your QMS balance, send QMS, encrypt/decrypt wallet-bound memos and private invoices, deploy or interact with Strategy Lab and Governance contracts, and save synced user preferences.",
  },
  {
    id: "how-qms-pay-works",
    category: "QMS Pay",
    question: "How does QMS Pay work?",
    answer:
      "QMS Pay (/pay) provides four integrated tabs: Send QMS validates recipient addresses, balances, and gas estimates before opening a transaction preview and submitting a native transfer via your wallet; Receive displays your wallet address, current balance, QMS Scan link, and faucet shortcut; Encrypted Memo and Private Invoices add client-side AES-256-GCM privacy tools linked to your transactions.",
  },
  {
    id: "what-are-quantum-privacy",
    category: "QMS Pay",
    question: "What are Quantum + Privacy features?",
    answer:
      "Inside QMS Pay, Privacy refers to client-side Web Crypto AES-256-GCM encryption (PBKDF2-SHA256) used by Encrypted Payment Memos and Private Invoices—keys and passphrases stay in your browser, invoice secrets ride in the #key= URL fragment, and sensitive details are never written to public on-chain calldata. For finality transparency, QMS Pulse reports real QMS Testnet RPC block finality status while honestly noting that ordinary EVM wallet signatures use ECDSA and are not labeled as quantum-proof verification.",
  },
  {
    id: "how-create-strategy",
    category: "Strategy Lab",
    question: "How do I create a strategy?",
    answer:
      "Go to Strategy Lab (/strategy). If no QmsStrategyVault contract is active yet, connect your wallet and either click Deploy Strategy Contract or verify an existing 0x address. Next, enter your Lock Amount in QMS, select a 7, 30, or 90-day preset, check the Strategy Terms Summary (unlock date, withdrawal rule, and funded reward pool balance), click Review Terms & Lock QMS, and confirm the deposit in your wallet.",
  },
  {
    id: "how-governance-rewards-works",
    category: "Governance",
    question: "How does Governance & Rewards work?",
    answer:
      "Open Governance & Rewards (/governance). When a verified QmsGovernanceRewards contract is active (or deployed from your wallet), stake QMS under Snapshot Voting Power so checkpoint balances prevent last-minute manipulation. Vote For, Against, or Abstain once per proposal under Community Proposals. Contract admins can publish proposals and allocate rewards from the pre-funded reward budget, and eligible users can claim allocated rewards on-chain.",
  },
  {
    id: "what-block-intelligence-shows",
    category: "Network",
    question: "What information does Block Intelligence show?",
    answer:
      "Block Intelligence (/intelligence) displays live QMS Testnet block height, RPC source and latency, finality analytics (finalized block height, block lag, estimated finality time), latest block reward, mining difficulty, daily transactions, interactive Recharts graphs, and a Latest Blocks inspector showing validator/miner address, nonce, gas used %, and reward breakdown (miner, finalization proof, finalization, and burnt share).",
  },
  {
    id: "where-activity-history",
    category: "Activity",
    question: "Where can I find my activity history?",
    answer:
      "Open Activity Center (/activity) from the sidebar or use the top search bar. It lists your QMS payments, Private Invoices, Strategy Lab deposits/withdrawals, Governance votes/claims, and recent network transactions, with category filter tabs, tx hash/address search, manual on-chain receipt verification, QMS Scan explorer links, and clear provenance badges.",
  },
  {
    id: "are-stats-live",
    category: "Network",
    question: "Are network statistics live?",
    answer:
      "Yes. QMS Pulse streams live blocks over wss://rpc.testnet.qms.finance with automatic HTTPS RPC and configurable backup RPC failover, paired with QMS Scan v2 APIs for historical block and daily transaction stats. When a metric, endpoint, or smart contract is unavailable or not deployed, QMS Pulse shows Loading or Unavailable rather than inventing fake numbers.",
  },
  {
    id: "is-official-product",
    category: "About",
    question: "Is QMS Pulse an official QMS Network product?",
    answer:
      "No. QMS Pulse is an independent community application built for QMS Testnet participants and is not an official QMS Network product or endorsed by QMS. Links to the official QMS website, documentation, X, Telegram, explorer, faucet, and status page are provided in the footer and Settings for direct verification.",
  },
] as const;
