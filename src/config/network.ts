import { defineChain, type Chain } from "viem";

export interface QmsNetworkConfig {
  readonly name: string;
  readonly chainId: number;
  readonly rpcUrl: string;
  readonly wsRpcUrl: string;
  readonly backupRpcUrl: string | null;
  readonly explorerUrl: string;
  readonly explorerApiUrl: string;
  readonly faucetUrl: string;
  readonly statusUrl: string;
  readonly repositoryUrl: string | null;
  readonly nativeCurrency: {
    readonly name: string;
    readonly symbol: string;
    readonly decimals: number;
  };
}

export interface QmsOfficialResource {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly url: string;
  readonly icon:
    | "website"
    | "docs"
    | "x"
    | "telegram"
    | "explorer"
    | "faucet"
    | "status";
}

function parseChainId(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const DEFAULT_EXPLORER_URL =
  process.env.NEXT_PUBLIC_QMS_EXPLORER_URL?.trim().replace(/\/+$/, "") ||
  "https://testnet.qmsscan.io";

const DEFAULT_FAUCET_URL =
  process.env.NEXT_PUBLIC_QMS_FAUCET_URL?.trim().replace(/\/+$/, "") ||
  "https://faucet.testnet.qms.finance";

const DEFAULT_STATUS_URL =
  process.env.NEXT_PUBLIC_QMS_STATUS_URL?.trim().replace(/\/+$/, "") ||
  "https://status.testnet.qms.finance";

const REPO_URL_RAW = process.env.NEXT_PUBLIC_GITHUB_REPO_URL?.trim() || null;

/**
 * Centralized QMS Testnet network configuration.
 * All RPC, WebSocket, explorer, faucet, status, and chain metadata resolves from here.
 */
export const QMS_TESTNET: QmsNetworkConfig = {
  name: "QMS Testnet",
  chainId: parseChainId(process.env.NEXT_PUBLIC_QMS_CHAIN_ID, 19480),
  rpcUrl:
    process.env.NEXT_PUBLIC_QMS_RPC_URL?.trim() ||
    "https://rpc.testnet.qms.finance",
  wsRpcUrl:
    process.env.NEXT_PUBLIC_QMS_WS_RPC_URL?.trim() ||
    "wss://rpc.testnet.qms.finance",
  backupRpcUrl: process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL?.trim() || null,
  explorerUrl: DEFAULT_EXPLORER_URL,
  explorerApiUrl: `${DEFAULT_EXPLORER_URL}/api/v2`,
  faucetUrl: DEFAULT_FAUCET_URL,
  statusUrl: DEFAULT_STATUS_URL,
  repositoryUrl:
    REPO_URL_RAW && /^https?:\/\/.+/.test(REPO_URL_RAW) ? REPO_URL_RAW : null,
  nativeCurrency: {
    name: "QMS",
    symbol: "QMS",
    decimals: 18,
  },
};

export const QMS_OFFICIAL_RESOURCES: readonly QmsOfficialResource[] = [
  {
    id: "website",
    label: "QMS Website",
    description: "Official QMS network overview",
    url: "https://qms.finance/",
    icon: "website",
  },
  {
    id: "docs",
    label: "QMS Documentation",
    description: "Protocol specs & developer guides",
    url: "https://docs.qms.finance/",
    icon: "docs",
  },
  {
    id: "x",
    label: "QMS on X",
    description: "@QMSnetwork announcements",
    url: "https://x.com/QMSnetwork",
    icon: "x",
  },
  {
    id: "telegram",
    label: "QMS Telegram",
    description: "Official community channel",
    url: "https://t.me/QMSNetworkOfficial",
    icon: "telegram",
  },
  {
    id: "explorer",
    label: "Testnet Explorer",
    description: "Inspect blocks, txs & contracts",
    url: QMS_TESTNET.explorerUrl,
    icon: "explorer",
  },
  {
    id: "faucet",
    label: "Testnet Faucet",
    description: "Request QMS Testnet funds",
    url: QMS_TESTNET.faucetUrl,
    icon: "faucet",
  },
  {
    id: "status",
    label: "Network Status",
    description: "Live RPC & testnet health",
    url: QMS_TESTNET.statusUrl,
    icon: "status",
  },
] as const;

export function createQmsChain(backupRpcOverride?: string | null): Chain {
  const rpcUrls = [QMS_TESTNET.rpcUrl];
  const backup = backupRpcOverride?.trim() || QMS_TESTNET.backupRpcUrl;
  if (backup && backup !== QMS_TESTNET.rpcUrl) {
    rpcUrls.push(backup);
  }

  return defineChain({
    id: QMS_TESTNET.chainId,
    name: QMS_TESTNET.name,
    nativeCurrency: QMS_TESTNET.nativeCurrency,
    rpcUrls: {
      default: {
        http: rpcUrls,
        webSocket: [QMS_TESTNET.wsRpcUrl],
      },
    },
    blockExplorers: {
      default: {
        name: "QMS Scan",
        url: QMS_TESTNET.explorerUrl,
      },
    },
    testnet: true,
  });
}

export const qmsTestnetChain = createQmsChain();

export function isValidRpcUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return (
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"))
    );
  } catch {
    return false;
  }
}

export function getExplorerAddressUrl(address: string): string {
  return `${QMS_TESTNET.explorerUrl}/address/${address}`;
}

export function getExplorerTxUrl(hash: string): string {
  return `${QMS_TESTNET.explorerUrl}/tx/${hash}`;
}

export function getExplorerBlockUrl(blockNumber: number | bigint | string): string {
  return `${QMS_TESTNET.explorerUrl}/block/${blockNumber.toString()}`;
}
