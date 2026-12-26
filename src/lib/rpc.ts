import {
  createPublicClient,
  http,
  fallback,
  type Address,
  type Hash,
  type PublicClient,
  type Transport,
} from "viem";
import { createQmsChain, isValidRpcUrl, QMS_TESTNET } from "@/config/network";

export interface RpcEndpointResult<T> {
  data: T;
  rpcUrl: string;
  usedBackup: boolean;
  latencyMs: number;
}

export interface ChainHeadSnapshot {
  chainId: number;
  chainIdVerified: boolean;
  latestBlockNumber: bigint;
  latestBlockTimestamp: number;
  latestTxCount: number;
  finalizedBlockNumber: bigint | null;
  finalityLagBlocks: number | null;
  gasPriceWei: bigint;
  difficulty: bigint | null;
  activeRpcUrl: string;
  usedBackup: boolean;
  latencyMs: number;
  fetchedAt: string;
}

export interface VerifiedTransactionResult {
  hash: Hash;
  status: "success" | "reverted" | "pending";
  from: Address;
  to: Address | null;
  valueWei: bigint;
  blockNumber: bigint | null;
  finalizedBlockNumber: bigint | null;
  finalityStatus: "finalized" | "confirming" | "pending" | "reverted";
  confirmations: number;
  gasUsed: bigint | null;
  effectiveGasPrice: bigint | null;
  timestamp: number | null;
}

export class QmsRpcError extends Error {
  readonly code: "TIMEOUT" | "RATE_LIMITED" | "CHAIN_MISMATCH" | "UNAVAILABLE";
  readonly causeError?: unknown;

  constructor(
    message: string,
    code: "TIMEOUT" | "RATE_LIMITED" | "CHAIN_MISMATCH" | "UNAVAILABLE",
    causeError?: unknown
  ) {
    super(message);
    this.name = "QmsRpcError";
    this.code = code;
    this.causeError = causeError;
  }
}

export function resolveRpcEndpoints(backupRpcOverride?: string | null): string[] {
  const endpoints = [QMS_TESTNET.rpcUrl];
  const candidate = backupRpcOverride?.trim() || QMS_TESTNET.backupRpcUrl;
  if (candidate && isValidRpcUrl(candidate) && candidate !== QMS_TESTNET.rpcUrl) {
    endpoints.push(candidate);
  }
  return endpoints;
}

export function buildQmsTransport(backupRpcOverride?: string | null): Transport {
  const urls = resolveRpcEndpoints(backupRpcOverride);
  const transports = urls.map((url) =>
    http(url, {
      timeout: 8_000,
      retryCount: 2,
      retryDelay: 350,
    })
  );

  return transports.length > 1 ? fallback(transports) : transports[0]!;
}

export function createQmsPublicClient(
  rpcUrlOrBackup?: string | null,
  singleUrlOnly = false
): PublicClient {
  if (singleUrlOnly && rpcUrlOrBackup) {
    return createPublicClient({
      chain: createQmsChain(rpcUrlOrBackup),
      transport: http(rpcUrlOrBackup, {
        timeout: 8_000,
        retryCount: 1,
        retryDelay: 300,
      }),
    });
  }

  return createPublicClient({
    chain: createQmsChain(rpcUrlOrBackup),
    transport: buildQmsTransport(rpcUrlOrBackup),
  });
}

function classifyRpcError(err: unknown): QmsRpcError {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("too many requests")) {
    return new QmsRpcError("RPC rate limit exceeded. Retrying with backoff or backup RPC.", "RATE_LIMITED", err);
  }
  if (lower.includes("timeout") || lower.includes("aborted") || lower.includes("timed out")) {
    return new QmsRpcError("RPC request timed out.", "TIMEOUT", err);
  }
  if (err instanceof QmsRpcError) {
    return err;
  }
  return new QmsRpcError(msg || "QMS Testnet RPC unavailable.", "UNAVAILABLE", err);
}

/**
 * Executes an RPC operation against primary QMS RPC and automatically fails over
 * to configured backup RPC URL if the primary endpoint fails or rate-limits.
 */
export async function executeWithRpcFailover<T>(
  operation: (client: PublicClient, rpcUrl: string) => Promise<T>,
  backupRpcOverride?: string | null
): Promise<RpcEndpointResult<T>> {
  const endpoints = resolveRpcEndpoints(backupRpcOverride);
  let lastError: QmsRpcError | null = null;

  for (let i = 0; i < endpoints.length; i++) {
    const url = endpoints[i]!;
    const startedAt = Date.now();
    const client = createQmsPublicClient(url, true);

    try {
      const data = await operation(client, url);
      return {
        data,
        rpcUrl: url,
        usedBackup: i > 0,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      lastError = classifyRpcError(err);
      // Brief pause on rate limit before attempting backup endpoint
      if (lastError.code === "RATE_LIMITED" && i < endpoints.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }

  throw lastError ?? new QmsRpcError("All configured QMS RPC endpoints failed.", "UNAVAILABLE");
}

/**
 * Verifies the remote RPC reports QMS Testnet Chain ID (19480) and fetches
 * current head, finalized head, and gas price.
 */
export async function fetchChainHeadSnapshot(
  backupRpcOverride?: string | null
): Promise<ChainHeadSnapshot> {
  const result = await executeWithRpcFailover(async (client) => {
    const chainId = await client.getChainId();
    if (chainId !== QMS_TESTNET.chainId) {
      throw new QmsRpcError(
        `Unexpected chain ID ${chainId}; expected ${QMS_TESTNET.chainId} (${QMS_TESTNET.name}).`,
        "CHAIN_MISMATCH"
      );
    }

    const [latestBlock, gasPrice, finalizedBlock] = await Promise.all([
      client.getBlock({ blockTag: "latest" }),
      client.getGasPrice(),
      client.getBlock({ blockTag: "finalized" }).catch(() => null),
    ]);

    const latestNum = latestBlock.number ?? 0n;
    const finalizedNum = finalizedBlock?.number ?? null;
    const lag =
      finalizedNum !== null && latestNum >= finalizedNum
        ? Number(latestNum - finalizedNum)
        : null;

    return {
      chainId,
      chainIdVerified: true,
      latestBlockNumber: latestNum,
      latestBlockTimestamp: Number(latestBlock.timestamp) * 1000,
      latestTxCount: latestBlock.transactions.length,
      finalizedBlockNumber: finalizedNum,
      finalityLagBlocks: lag,
      gasPriceWei: gasPrice,
      difficulty:
        latestBlock.difficulty && latestBlock.difficulty > 0n
          ? latestBlock.difficulty
          : null,
    };
  }, backupRpcOverride);

  return {
    ...result.data,
    activeRpcUrl: result.rpcUrl,
    usedBackup: result.usedBackup,
    latencyMs: result.latencyMs,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchNativeBalance(
  address: Address,
  backupRpcOverride?: string | null
): Promise<RpcEndpointResult<bigint>> {
  return executeWithRpcFailover(async (client) => {
    const chainId = await client.getChainId();
    if (chainId !== QMS_TESTNET.chainId) {
      throw new QmsRpcError(
        `Chain mismatch (${chainId} != ${QMS_TESTNET.chainId})`,
        "CHAIN_MISMATCH"
      );
    }
    return client.getBalance({ address });
  }, backupRpcOverride);
}

export async function verifyTransactionOnChain(
  txHash: Hash,
  backupRpcOverride?: string | null
): Promise<VerifiedTransactionResult> {
  const { data } = await executeWithRpcFailover(async (client) => {
    const chainId = await client.getChainId();
    if (chainId !== QMS_TESTNET.chainId) {
      throw new QmsRpcError(
        `Chain mismatch (${chainId} != ${QMS_TESTNET.chainId})`,
        "CHAIN_MISMATCH"
      );
    }

    const tx = await client.getTransaction({ hash: txHash });
    const receipt = await client
      .getTransactionReceipt({ hash: txHash })
      .catch(() => null);

    if (!receipt) {
      return {
        hash: txHash,
        status: "pending" as const,
        from: tx.from,
        to: tx.to,
        valueWei: tx.value,
        blockNumber: null,
        finalizedBlockNumber: null,
        finalityStatus: "pending" as const,
        confirmations: 0,
        gasUsed: null,
        effectiveGasPrice: null,
        timestamp: null,
      };
    }

    const [headBlock, txBlock, finalizedBlock] = await Promise.all([
      client.getBlockNumber(),
      client.getBlock({ blockNumber: receipt.blockNumber }).catch(() => null),
      client.getBlock({ blockTag: "finalized" }).catch(() => null),
    ]);

    const confirmations =
      headBlock >= receipt.blockNumber
        ? Number(headBlock - receipt.blockNumber + 1n)
        : 1;

    const finalizedNum = finalizedBlock?.number ?? null;
    const finalityStatus: "finalized" | "confirming" | "reverted" =
      receipt.status !== "success"
        ? "reverted"
        : finalizedNum !== null && receipt.blockNumber <= finalizedNum
          ? "finalized"
          : "confirming";

    return {
      hash: txHash,
      status: receipt.status === "success" ? ("success" as const) : ("reverted" as const),
      from: tx.from,
      to: tx.to,
      valueWei: tx.value,
      blockNumber: receipt.blockNumber,
      finalizedBlockNumber: finalizedNum,
      finalityStatus,
      confirmations,
      gasUsed: receipt.gasUsed,
      effectiveGasPrice: receipt.effectiveGasPrice ?? null,
      timestamp: txBlock ? Number(txBlock.timestamp) * 1000 : null,
    };
  }, backupRpcOverride);

  return data;
}

/**
 * Checks whether a contract address has non-empty deployed bytecode on QMS Testnet (19480).
 */
export async function checkContractDeployed(
  contractAddress: Address,
  backupRpcOverride?: string | null
): Promise<boolean> {
  try {
    const { data } = await executeWithRpcFailover(async (client) => {
      const chainId = await client.getChainId();
      if (chainId !== QMS_TESTNET.chainId) {
        return false;
      }
      const code = await client.getCode({ address: contractAddress });
      return Boolean(code && code !== "0x");
    }, backupRpcOverride);
    return data;
  } catch {
    return false;
  }
}
