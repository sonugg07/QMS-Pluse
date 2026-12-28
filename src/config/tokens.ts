import { formatUnits, parseUnits, zeroAddress, type Address } from "viem";

export interface QmsTokenInfo {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  isNative: boolean;
  verified: boolean;
  logo?: string;
  exchangeRateUsd?: string | null;
  holdersCount?: number | null;
}

/**
 * Native QMS asset + canonical ERC-20 contracts verified on testnet.qmsscan.io (Chain 19480).
 * Additional ERC-20 tokens are loaded dynamically from QMS Scan API + verified on-chain.
 */
export const CANONICAL_QMS_TOKENS: readonly QmsTokenInfo[] = [
  {
    address: zeroAddress,
    symbol: "QMS",
    name: "QMS Native",
    decimals: 18,
    isNative: true,
    verified: true,
    logo: "/qms-logo.png",
    exchangeRateUsd: null,
  },
  {
    address: "0xDd4D61DF875cc613E1372c78827a5F4C2741bf11",
    symbol: "USDC",
    name: "USD Coin",
    decimals: 6,
    isNative: false,
    verified: true,
    logo: "/logos/tokens/usdc.png",
    exchangeRateUsd: null,
  },
  {
    address: "0x5D1386fC130143F92511bC2D18124D3E414ed429",
    symbol: "USDT",
    name: "Tether USD",
    decimals: 6,
    isNative: false,
    verified: true,
    logo: "/logos/tokens/usdt.png",
    exchangeRateUsd: null,
  },
  {
    address: "0x43D7c8434A5290a32C8725224870ad6f85132a31",
    symbol: "WETH",
    name: "Wrapped Ether",
    decimals: 18,
    isNative: false,
    verified: true,
    logo: "/logos/tokens/weth.png",
    exchangeRateUsd: null,
  },
  {
    address: "0x5eBfE302200a5b22E182a5C0D10444Fe44b2A678",
    symbol: "WBTC",
    name: "Wrapped Bitcoin",
    decimals: 8,
    isNative: false,
    verified: true,
    logo: "/logos/tokens/btc.png",
    exchangeRateUsd: null,
  },
  {
    address: "0x9AA510295aC664A3d5A3182a3eFe959DE2B12c34",
    symbol: "WQMS",
    name: "Wrapped QMS",
    decimals: 18,
    isNative: false,
    verified: true,
    logo: "/qms-logo.png",
    exchangeRateUsd: null,
  },
] as const;

export const ERC20_MINIMAL_ABI = [
  {
    type: "function",
    name: "name",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
  {
    type: "function",
    name: "symbol",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

/**
 * Parses a decimal token amount string into base units respecting `decimals`.
 */
export function parseTokenAmountUnits(raw: string, decimals: number): bigint {
  const trimmed = raw.trim();
  const safeDecimals = Math.max(0, Math.min(36, Math.trunc(decimals)));
  const pattern =
    safeDecimals === 0
      ? /^\d+$/
      : new RegExp(`^\\d+(\\.\\d{1,${safeDecimals}})?$`);

  if (!trimmed || !pattern.test(trimmed)) {
    throw new Error(
      `Enter a valid positive amount (up to ${safeDecimals} decimals).`
    );
  }

  const parsed = parseUnits(trimmed, safeDecimals);
  if (parsed <= 0n) {
    throw new Error("Payment amount must be greater than 0.");
  }
  return parsed;
}

/**
 * Formats base token units with exact decimal precision.
 */
export function formatTokenUnits(
  rawUnits: string | bigint | null | undefined,
  decimals: number,
  maxFractionDigits = 6
): string {
  if (rawUnits === null || rawUnits === undefined) return "0";
  try {
    const val = typeof rawUnits === "bigint" ? rawUnits : BigInt(rawUnits);
    const full = formatUnits(val, decimals);
    const [whole, frac] = full.split(".");
    if (!frac) return whole ?? "0";
    const clipped = frac.slice(0, maxFractionDigits).replace(/0+$/, "");
    return clipped ? `${whole}.${clipped}` : (whole ?? "0");
  } catch {
    return "0";
  }
}

export function findCanonicalToken(
  address: string | null | undefined
): QmsTokenInfo | undefined {
  if (!address) return CANONICAL_QMS_TOKENS[0];
  const target = address.toLowerCase();
  return CANONICAL_QMS_TOKENS.find((t) => t.address.toLowerCase() === target);
}
