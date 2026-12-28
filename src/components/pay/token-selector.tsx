"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  Coins,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { type Address } from "viem";
import {
  CANONICAL_QMS_TOKENS,
  formatTokenUnits,
  type QmsTokenInfo,
} from "@/config/tokens";
import { cn, truncateHex } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

export interface SelectableToken extends QmsTokenInfo {
  balanceWei: string | null;
  supported: boolean;
  reason?: string;
}

interface TokenSelectorProps {
  walletAddress?: Address;
  selectedToken: SelectableToken;
  onSelectToken: (token: SelectableToken) => void;
}

export function TokenSelector({
  walletAddress,
  selectedToken,
  onSelectToken,
}: TokenSelectorProps) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tokens, setTokens] = useState<SelectableToken[]>(() =>
    CANONICAL_QMS_TOKENS.map((t) => ({
      ...t,
      balanceWei: null,
      supported: true,
    }))
  );

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("q", search.trim());
        if (walletAddress) params.set("wallet", walletAddress);
        const qs = params.toString() ? `?${params.toString()}` : "";
        const res = await fetch(`/api/tokens${qs}`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { tokens?: SelectableToken[] };
        if (active && Array.isArray(json.tokens)) {
          setTokens(json.tokens);
          const refreshedSelected = json.tokens.find(
            (t) =>
              t.address.toLowerCase() === selectedToken.address.toLowerCase()
          );
          if (refreshedSelected) {
            onSelectToken(refreshedSelected);
          }
        }
      } catch {
        // Retain last verified token list on transient failure
      } finally {
        if (active) setLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, walletAddress]); // eslint-disable-line react-hooks/exhaustive-deps

  const formattedSelectedBalance =
    selectedToken.balanceWei !== null
      ? `${formatTokenUnits(selectedToken.balanceWei, selectedToken.decimals, 6)} ${selectedToken.symbol}`
      : "—";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#0F172A] dark:text-[#F1F5FC]">
          Verified QMS Testnet Token
        </span>
        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
          Balance: {formattedSelectedBalance}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#0D58F2]/50 dark:border-[#2A3B68] dark:bg-[#10182C]"
      >
        <div className="flex items-center gap-2.5">
          {selectedToken.logo ? (
            <Image
              src={selectedToken.logo}
              alt={selectedToken.symbol}
              width={22}
              height={22}
              unoptimized
              className="h-5 w-5 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0D58F2]/15 text-[#0D58F2]">
              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
              <span>{selectedToken.symbol}</span>
              <span className="font-normal text-slate-500 dark:text-slate-400">
                · {selectedToken.name}
              </span>
              {selectedToken.verified ? (
                <ShieldCheck
                  className="h-3.5 w-3.5 text-emerald-500"
                  aria-label="Verified token contract"
                />
              ) : null}
            </div>
            <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              {selectedToken.isNative
                ? `Native Gas Asset · ${selectedToken.decimals} decimals`
                : `${truncateHex(selectedToken.address, 6, 4)} · ${selectedToken.decimals} decimals`}
            </p>
          </div>
        </div>

        <span className="font-mono text-[11px] font-semibold text-[#0D58F2] dark:text-[#67E8F9]">
          {open ? "Close ▲" : "Change ▼"}
        </span>
      </button>

      {open ? (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 shadow-sm dark:border-[#2A3B68] dark:bg-[#0E1629]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search token symbol, name, or paste 0x ERC-20 address…"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {loading && tokens.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Searching verified tokens on QMS Testnet…</span>
              </div>
            ) : tokens.length === 0 ? (
              <p className="py-3 text-center text-xs text-slate-500">
                No verified ERC-20 token matched your search on Chain 19480.
              </p>
            ) : (
              tokens.map((tok) => {
                const isSelected =
                  tok.address.toLowerCase() ===
                  selectedToken.address.toLowerCase();
                const balLabel =
                  tok.balanceWei !== null
                    ? formatTokenUnits(tok.balanceWei, tok.decimals, 6)
                    : "—";

                return (
                  <button
                    key={tok.address}
                    type="button"
                    disabled={!tok.supported}
                    onClick={() => {
                      if (!tok.supported) return;
                      onSelectToken(tok);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                      !tok.supported
                        ? "cursor-not-allowed border-amber-200/70 bg-amber-50/50 opacity-65 dark:border-amber-500/20 dark:bg-amber-950/20"
                        : isSelected
                          ? "border-[#0D58F2] bg-[#EDF4FF] dark:border-[#38BDF8] dark:bg-[#19284C]"
                          : "border-slate-200 bg-white hover:border-[#0D58F2]/40 dark:border-[#24345C] dark:bg-[#131C33]"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {tok.logo ? (
                        <Image
                          src={tok.logo}
                          alt={tok.symbol}
                          width={20}
                          height={20}
                          unoptimized
                          className="h-5 w-5 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600 dark:bg-[#1D2B4E] dark:text-slate-300">
                          <Coins className="h-3 w-3" aria-hidden="true" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                            {tok.symbol}
                          </span>
                          <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {tok.name}
                          </span>
                          {tok.verified ? (
                            <Badge variant="success" className="px-1.5 py-0 text-[9px]">
                              Verified
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="px-1.5 py-0 text-[9px]">
                              <ShieldAlert className="h-2.5 w-2.5" />
                              Unverified
                            </Badge>
                          )}
                        </div>
                        <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {tok.isNative
                            ? "Native QMS"
                            : `${truncateHex(tok.address, 6, 4)} · ${tok.decimals} dec`}
                          {tok.reason ? ` · ${tok.reason}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono text-[11px]">
                      <div className="flex items-center justify-end gap-1 font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                        <span>{balLabel}</span>
                        {isSelected ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#0D58F2] dark:text-[#67E8F9]" />
                        ) : null}
                      </div>
                      {tok.exchangeRateUsd ? (
                        <p className="text-[10px] text-slate-500">
                          ${Number(tok.exchangeRateUsd).toFixed(4)}
                        </p>
                      ) : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
