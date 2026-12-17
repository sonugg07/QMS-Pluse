import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merges Tailwind CSS class names cleanly, resolving style conflicts.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Truncates an EVM hex address or transaction hash for compact display.
 */
export function truncateHex(value: string, startChars = 6, endChars = 4): string {
  if (value.length <= startChars + endChars + 2) {
    return value;
  }
  return `${value.slice(0, startChars)}…${value.slice(-endChars)}`;
}
