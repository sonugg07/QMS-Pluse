import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress, zeroAddress, type Address } from "viem";
import {
  CANONICAL_QMS_TOKENS,
  ERC20_MINIMAL_ABI,
  type QmsTokenInfo,
} from "@/config/tokens";
import { QMS_TESTNET } from "@/config/network";
import {
  fetchExplorerContractVerification,
  fetchExplorerTokens,
} from "@/lib/explorer";
import { executeWithRpcFailover } from "@/lib/rpc";

export const dynamic = "force-dynamic";

export interface TokenBalanceEntry extends QmsTokenInfo {
  balanceWei: string | null;
  supported: boolean;
  reason?: string;
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const walletParam = request.nextUrl.searchParams.get("wallet")?.trim() ?? "";
  const backupRpc = request.nextUrl.searchParams.get("backupRpc")?.trim() || null;

  let walletAddress: Address | null = null;
  if (walletParam) {
    if (!isAddress(walletParam)) {
      return NextResponse.json(
        { error: "Invalid wallet address." },
        { status: 400 }
      );
    }
    walletAddress = getAddress(walletParam);
  }

  const tokenMap = new Map<string, TokenBalanceEntry>();
  for (const canonical of CANONICAL_QMS_TOKENS) {
    tokenMap.set(canonical.address.toLowerCase(), {
      ...canonical,
      balanceWei: null,
      supported: true,
    });
  }

  // If query is an explicit EVM contract address, inspect it directly on-chain & on QMS Scan
  if (query && isAddress(query) && query.toLowerCase() !== zeroAddress) {
    const tokenAddr = getAddress(query);
    if (!tokenMap.has(tokenAddr.toLowerCase())) {
      try {
        const verification = await fetchExplorerContractVerification(tokenAddr);
        const { data: onChainMeta } = await executeWithRpcFailover<{
          name: string;
          symbol: string;
          decimals: number;
        } | null>(async (client) => {
          const bytecode = await client.getCode({ address: tokenAddr });
          if (!bytecode || bytecode === "0x") {
            return null;
          }
          const [name, symbol, decimals] = await Promise.all([
            client.readContract({
              address: tokenAddr,
              abi: ERC20_MINIMAL_ABI,
              functionName: "name",
            }),
            client.readContract({
              address: tokenAddr,
              abi: ERC20_MINIMAL_ABI,
              functionName: "symbol",
            }),
            client.readContract({
              address: tokenAddr,
              abi: ERC20_MINIMAL_ABI,
              functionName: "decimals",
            }),
          ]);
          return {
            name: String(name || verification.contractName || "ERC-20 Token"),
            symbol: String(symbol || "TOKEN"),
            decimals: Number(decimals),
          };
        }, backupRpc);

        if (onChainMeta) {
          tokenMap.set(tokenAddr.toLowerCase(), {
            address: tokenAddr,
            name: onChainMeta.name,
            symbol: onChainMeta.symbol,
            decimals: onChainMeta.decimals,
            isNative: false,
            verified: verification.isVerified,
            supported: verification.isVerified,
            balanceWei: null,
            reason: verification.isVerified
              ? undefined
              : "Contract source is not verified on QMS Scan.",
          });
        }
      } catch {
        // Ignore unresolvable token contracts (never expose unverified payable targets)
      }
    }
  } else {
    // Dynamically discover verified ERC-20 tokens from QMS Scan API
    try {
      const explorerTokens = await fetchExplorerTokens({
        query: query || undefined,
        limit: 20,
      });

      const candidates = explorerTokens.filter(
        (t) => !tokenMap.has(t.address.toLowerCase())
      );

      // Verify contract status cleanly in parallel for discovered tokens
      const checks = await Promise.all(
        candidates.slice(0, 12).map(async (item) => {
          const verification = await fetchExplorerContractVerification(
            item.address
          );
          return { item, verification };
        })
      );

      for (const { item, verification } of checks) {
        if (!verification.isVerified) continue;
        tokenMap.set(item.address.toLowerCase(), {
          address: getAddress(item.address),
          name: item.name,
          symbol: item.symbol,
          decimals: item.decimals,
          isNative: false,
          verified: true,
          supported: true,
          balanceWei: null,
          exchangeRateUsd: item.exchangeRateUsd,
          holdersCount: item.holdersCount,
          logo: item.iconUrl ?? undefined,
        });
      }

      // Enrich canonical tokens with live price feed / holder data if returned
      for (const item of explorerTokens) {
        const existing = tokenMap.get(item.address.toLowerCase());
        if (existing) {
          existing.exchangeRateUsd = item.exchangeRateUsd;
          existing.holdersCount = item.holdersCount;
        }
      }
    } catch {
      // Keep canonical verified tokens if QMS Scan API is temporarily degraded
    }
  }

  let tokens = Array.from(tokenMap.values());
  if (query && !isAddress(query)) {
    const qLower = query.toLowerCase();
    tokens = tokens.filter(
      (t) =>
        t.symbol.toLowerCase().includes(qLower) ||
        t.name.toLowerCase().includes(qLower) ||
        t.address.toLowerCase().includes(qLower)
    );
  }

  // Fetch real live balances from QMS Testnet RPC when a wallet is connected
  if (walletAddress && tokens.length > 0) {
    try {
      await executeWithRpcFailover(async (client) => {
        const chainId = await client.getChainId();
        if (chainId !== QMS_TESTNET.chainId) return;

        await Promise.all(
          tokens.map(async (tok) => {
            try {
              if (tok.isNative) {
                const bal = await client.getBalance({ address: walletAddress! });
                tok.balanceWei = bal.toString();
              } else {
                const bal = await client.readContract({
                  address: tok.address,
                  abi: ERC20_MINIMAL_ABI,
                  functionName: "balanceOf",
                  args: [walletAddress!],
                });
                tok.balanceWei = bal.toString();
              }
            } catch {
              tok.balanceWei = null;
            }
          })
        );
      }, backupRpc);
    } catch {
      // Leave balances null if RPC unreachable
    }
  }

  return NextResponse.json({
    chainId: QMS_TESTNET.chainId,
    tokens,
    fetchedAt: new Date().toISOString(),
  });
}
