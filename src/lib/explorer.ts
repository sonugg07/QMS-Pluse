import { QMS_TESTNET } from "@/config/network";

export interface ExplorerStats {
  averageBlockTimeMs: number | null;
  finalizedBlockNumber: number | null;
  totalBlocks: number | null;
  totalTransactions: number | null;
  transactionsToday: number | null;
  totalAddresses: number | null;
  gasUsedToday: string | null;
  networkUtilizationPct: number | null;
  gasPricesGwei: {
    slow: number | null;
    average: number | null;
    fast: number | null;
  } | null;
}

export interface ExplorerBlockItem {
  height: number;
  hash: string;
  timestamp: string;
  transactionsCount: number;
  difficulty: string | null;
  nonce: string | null;
  finality: string;
  minerAddress: string;
  gasUsed: string;
  gasLimit: string;
  gasUsedPct: number | null;
  baseFeePerGas: string | null;
  burntFeesWei: string | null;
  transactionFeesWei: string | null;
  priorityFeeWei: string | null;
  totalRewardWei: string | null;
  rewardBreakdown: {
    miner: string;
    finalization: string;
    finalizationProof: string;
    burnt: string;
  } | null;
}

export interface ExplorerTxItem {
  hash: string;
  blockNumber: number | null;
  timestamp: string | null;
  from: string;
  to: string | null;
  toName?: string | null;
  valueWei: string;
  feeWei: string | null;
  status: string | null;
  method: string | null;
  methodSelector?: string | null;
  confirmations: number | null;
  finality: string | null;
}

export interface ExplorerTokenTransferItem {
  txHash: string;
  blockNumber: number | null;
  timestamp: string | null;
  from: string;
  to: string;
  tokenAddress: string;
  tokenSymbol: string;
  tokenName: string;
  decimals: number;
  amountWei: string;
  method: string | null;
  transferType: string | null;
}

export interface DailyTxPoint {
  date: string;
  transactionsCount: number;
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const responseCache = new Map<string, CacheEntry<unknown>>();

async function fetchExplorerJson<T>(
  path: string,
  ttlMs = 8_000
): Promise<T> {
  const url = `${QMS_TESTNET.explorerApiUrl}${path}`;
  const now = Date.now();
  const cached = responseCache.get(url);
  if (cached && cached.expiresAt > now) {
    return cached.data as T;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9_000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      next: { revalidate: Math.max(1, Math.floor(ttlMs / 1000)) },
    });

    if (res.status === 429) {
      throw new Error("QMS Scan API rate limit reached (HTTP 429).");
    }
    if (!res.ok) {
      throw new Error(`QMS Scan API returned HTTP ${res.status}.`);
    }

    const json = (await res.json()) as T;
    responseCache.set(url, { data: json, expiresAt: now + ttlMs });
    return json;
  } finally {
    clearTimeout(timer);
  }
}

function toNumberOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export async function fetchExplorerStats(): Promise<ExplorerStats> {
  const raw = await fetchExplorerJson<Record<string, unknown>>("/stats", 10_000);
  const gasPrices = raw.gas_prices as Record<string, unknown> | undefined;

  return {
    averageBlockTimeMs: toNumberOrNull(raw.average_block_time),
    finalizedBlockNumber: toNumberOrNull(raw.finalized_block_number),
    totalBlocks: toNumberOrNull(raw.total_blocks),
    totalTransactions: toNumberOrNull(raw.total_transactions),
    transactionsToday: toNumberOrNull(raw.transactions_today),
    totalAddresses: toNumberOrNull(raw.total_addresses),
    gasUsedToday: typeof raw.gas_used_today === "string" ? raw.gas_used_today : null,
    networkUtilizationPct: toNumberOrNull(raw.network_utilization_percentage),
    gasPricesGwei: gasPrices
      ? {
          slow: toNumberOrNull(gasPrices.slow),
          average: toNumberOrNull(gasPrices.average),
          fast: toNumberOrNull(gasPrices.fast),
        }
      : null,
  };
}

function mapExplorerBlock(item: Record<string, unknown>): ExplorerBlockItem {
  const minerObj = item.miner as Record<string, unknown> | undefined;
  const rewards = Array.isArray(item.rewards)
    ? (item.rewards as Array<Record<string, unknown>>)
    : [];
  const breakdown = item.reward_breakdown as Record<string, unknown> | undefined;

  const totalRewardWei = rewards.reduce<bigint>((acc, r) => {
    const val = typeof r.reward === "string" ? r.reward : "0";
    try {
      return acc + BigInt(val);
    } catch {
      return acc;
    }
  }, 0n);

  return {
    height: Number(item.height ?? 0),
    hash: String(item.hash ?? ""),
    timestamp: String(item.timestamp ?? ""),
    transactionsCount: Number(item.transactions_count ?? 0),
    difficulty:
      typeof item.difficulty === "string" && item.difficulty !== ""
        ? item.difficulty
        : null,
    nonce: typeof item.nonce === "string" ? item.nonce : null,
    finality: typeof item.finality === "string" ? item.finality : "unknown",
    minerAddress: typeof minerObj?.hash === "string" ? minerObj.hash : "",
    gasUsed: String(item.gas_used ?? "0"),
    gasLimit: String(item.gas_limit ?? "0"),
    gasUsedPct: toNumberOrNull(item.gas_used_percentage),
    baseFeePerGas:
      typeof item.base_fee_per_gas === "string" ? item.base_fee_per_gas : null,
    burntFeesWei:
      typeof item.burnt_fees === "string" ? item.burnt_fees : null,
    transactionFeesWei:
      typeof item.transaction_fees === "string" ? item.transaction_fees : null,
    priorityFeeWei:
      typeof item.priority_fee === "string" ? item.priority_fee : null,
    totalRewardWei: rewards.length > 0 ? totalRewardWei.toString() : null,
    rewardBreakdown: breakdown
      ? {
          miner: String(breakdown.miner ?? "0"),
          finalization: String(breakdown.finalization ?? "0"),
          finalizationProof: String(breakdown.finalization_proof ?? "0"),
          burnt: String(breakdown.burnt ?? "0"),
        }
      : null,
  };
}

export async function fetchExplorerBlocks(
  limit = 20
): Promise<ExplorerBlockItem[]> {
  const raw = await fetchExplorerJson<{ items?: Array<Record<string, unknown>> }>(
    "/blocks?type=block",
    8_000
  );
  const items = Array.isArray(raw.items) ? raw.items : [];
  return items.slice(0, limit).map(mapExplorerBlock);
}

export async function fetchDailyTxChart(): Promise<DailyTxPoint[]> {
  const raw = await fetchExplorerJson<{
    chart_data?: Array<{ date?: string; transactions_count?: number }>;
  }>("/stats/charts/transactions", 60_000);

  const items = Array.isArray(raw.chart_data) ? raw.chart_data : [];
  return items
    .filter(
      (pt): pt is { date: string; transactions_count: number } =>
        typeof pt.date === "string" && typeof pt.transactions_count === "number"
    )
    .map((pt) => ({
      date: pt.date,
      transactionsCount: pt.transactions_count,
    }))
    .slice(0, 30)
    .reverse();
}

function mapExplorerTx(item: Record<string, unknown>): ExplorerTxItem {
  const fromObj = item.from as Record<string, unknown> | undefined;
  const toObj = item.to as Record<string, unknown> | undefined;
  const feeObj = item.fee as Record<string, unknown> | undefined;
  const rawInput =
    typeof item.raw_input === "string"
      ? item.raw_input
      : typeof item.input === "string"
        ? item.input
        : "";
  const methodSelector =
    rawInput.startsWith("0x") && rawInput.length >= 10
      ? rawInput.slice(0, 10).toLowerCase()
      : null;

  return {
    hash: String(item.hash ?? ""),
    blockNumber: toNumberOrNull(item.block_number),
    timestamp: typeof item.timestamp === "string" ? item.timestamp : null,
    from: typeof fromObj?.hash === "string" ? fromObj.hash : "",
    to: typeof toObj?.hash === "string" ? toObj.hash : null,
    toName: typeof toObj?.name === "string" ? toObj.name : null,
    valueWei: typeof item.value === "string" ? item.value : "0",
    feeWei: typeof feeObj?.value === "string" ? feeObj.value : null,
    status: typeof item.status === "string" ? item.status : null,
    method: typeof item.method === "string" ? item.method : null,
    methodSelector,
    confirmations: toNumberOrNull(item.confirmations),
    finality: typeof item.finality === "string" ? item.finality : null,
  };
}

export async function fetchRecentNetworkTransactions(
  limit = 20
): Promise<ExplorerTxItem[]> {
  const raw = await fetchExplorerJson<{ items?: Array<Record<string, unknown>> }>(
    "/transactions?filter=validated",
    8_000
  );
  const items = Array.isArray(raw.items) ? raw.items : [];
  return items.slice(0, limit).map(mapExplorerTx);
}

export async function fetchAddressTransactions(
  address: string,
  limit = 25
): Promise<ExplorerTxItem[]> {
  const raw = await fetchExplorerJson<{ items?: Array<Record<string, unknown>> }>(
    `/addresses/${address}/transactions`,
    8_000
  );
  const items = Array.isArray(raw.items) ? raw.items : [];
  return items.slice(0, limit).map(mapExplorerTx);
}

export async function fetchAddressTokenTransfers(
  address: string,
  limit = 25
): Promise<ExplorerTokenTransferItem[]> {
  const raw = await fetchExplorerJson<{ items?: Array<Record<string, unknown>> }>(
    `/addresses/${address}/token-transfers`,
    8_000
  );
  const items = Array.isArray(raw.items) ? raw.items : [];

  return items
    .slice(0, limit)
    .map((item) => {
      const fromObj = item.from as Record<string, unknown> | undefined;
      const toObj = item.to as Record<string, unknown> | undefined;
      const tokenObj = item.token as Record<string, unknown> | undefined;
      const totalObj = item.total as Record<string, unknown> | undefined;
      const decimals =
        toNumberOrNull(totalObj?.decimals) ??
        toNumberOrNull(tokenObj?.decimals) ??
        18;

      return {
        txHash: String(item.transaction_hash ?? ""),
        blockNumber: toNumberOrNull(item.block_number),
        timestamp: typeof item.timestamp === "string" ? item.timestamp : null,
        from: typeof fromObj?.hash === "string" ? fromObj.hash : "",
        to: typeof toObj?.hash === "string" ? toObj.hash : "",
        tokenAddress:
          typeof tokenObj?.address_hash === "string" ? tokenObj.address_hash : "",
        tokenSymbol:
          typeof tokenObj?.symbol === "string" && tokenObj.symbol
            ? tokenObj.symbol
            : "ERC20",
        tokenName:
          typeof tokenObj?.name === "string" && tokenObj.name
            ? tokenObj.name
            : "ERC-20 Token",
        decimals,
        amountWei:
          typeof totalObj?.value === "string" && totalObj.value
            ? totalObj.value
            : "0",
        method: typeof item.method === "string" ? item.method : null,
        transferType: typeof item.type === "string" ? item.type : null,
      };
    })
    .filter((t) => Boolean(t.txHash));
}

export interface ExplorerTokenItem {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  holdersCount: number | null;
  exchangeRateUsd: string | null;
  iconUrl: string | null;
  type: string;
}

export async function fetchExplorerTokens(options?: {
  query?: string;
  limit?: number;
}): Promise<ExplorerTokenItem[]> {
  const q = options?.query?.trim();
  const limit = options?.limit ?? 30;
  const qs = q
    ? `/tokens?type=ERC-20&q=${encodeURIComponent(q)}`
    : "/tokens?type=ERC-20";
  const raw = await fetchExplorerJson<{ items?: Array<Record<string, unknown>> }>(
    qs,
    20_000
  );
  const items = Array.isArray(raw.items) ? raw.items : [];

  return items
    .filter((item) => {
      const symbol = String(item.symbol ?? "").trim();
      const addr = String(item.address_hash ?? "").trim();
      const decimals = toNumberOrNull(item.decimals);
      if (!symbol || !addr || decimals === null || decimals < 0 || decimals > 36) {
        return false;
      }
      // Exclude AMM LP receipt tokens from default payment list unless explicitly searched
      if (!q && symbol.toUpperCase() === "QWAP-LP") {
        return false;
      }
      return true;
    })
    .slice(0, limit)
    .map((item) => ({
      address: String(item.address_hash),
      name: String(item.name ?? item.symbol ?? "ERC-20 Token"),
      symbol: String(item.symbol ?? "TOKEN"),
      decimals: Number(item.decimals),
      holdersCount: toNumberOrNull(item.holders_count),
      exchangeRateUsd:
        typeof item.exchange_rate === "string" &&
        Number.isFinite(Number(item.exchange_rate)) &&
        Number(item.exchange_rate) > 0
          ? item.exchange_rate
          : null,
      iconUrl: typeof item.icon_url === "string" ? item.icon_url : null,
      type: String(item.type ?? "ERC-20"),
    }));
}

export async function fetchExplorerContractVerification(address: string): Promise<{
  isVerified: boolean;
  contractName: string | null;
}> {
  try {
    const raw = await fetchExplorerJson<Record<string, unknown>>(
      `/smart-contracts/${address}`,
      60_000
    );
    return {
      isVerified: Boolean(raw.is_verified || raw.is_fully_verified),
      contractName: typeof raw.name === "string" ? raw.name : null,
    };
  } catch {
    return { isVerified: false, contractName: null };
  }
}
