import { formatEther, formatGwei } from "viem";

/**
 * Formats wei into a clean human-readable QMS string without scientific notation.
 */
export function formatQms(
  wei: bigint | string | null | undefined,
  maxDecimals = 4
): string {
  if (wei === null || wei === undefined) return "—";
  try {
    const value = typeof wei === "string" ? BigInt(wei) : wei;
    const formatted = formatEther(value);
    const [whole, fraction = ""] = formatted.split(".");
    if (!fraction || maxDecimals <= 0) {
      return Number(whole).toLocaleString("en-US");
    }
    const trimmed = fraction.slice(0, maxDecimals).replace(/0+$/, "");
    const wholeStr = Number(whole).toLocaleString("en-US");
    return trimmed ? `${wholeStr}.${trimmed}` : wholeStr;
  } catch {
    return "—";
  }
}

export function formatGweiValue(wei: bigint | string | null | undefined): string {
  if (wei === null || wei === undefined) return "—";
  try {
    const value = typeof wei === "string" ? BigInt(wei) : wei;
    const gwei = Number(formatGwei(value));
    if (!Number.isFinite(gwei)) return "—";
    return gwei < 0.001 ? `${gwei.toFixed(6)} Gwei` : `${gwei.toFixed(3)} Gwei`;
  } catch {
    return "—";
  }
}

export function formatRelativeTime(isoOrEpochMs: string | number | null | undefined): string {
  if (isoOrEpochMs === null || isoOrEpochMs === undefined) return "—";
  const timestamp =
    typeof isoOrEpochMs === "number"
      ? isoOrEpochMs
      : Date.parse(isoOrEpochMs);
  if (!Number.isFinite(timestamp)) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 5) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}
