import { NextRequest, NextResponse } from "next/server";
import { isValidRpcUrl } from "@/config/network";
import {
  fetchDailyTxChart,
  fetchExplorerBlocks,
  fetchExplorerStats,
  fetchRecentNetworkTransactions,
} from "@/lib/explorer";
import { fetchChainHeadSnapshot } from "@/lib/rpc";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const backupParam = request.nextUrl.searchParams.get("backupRpc");
  const backupRpc =
    backupParam && isValidRpcUrl(backupParam) ? backupParam : null;

  const [headResult, statsResult, blocksResult, chartResult, txsResult] =
    await Promise.allSettled([
      fetchChainHeadSnapshot(backupRpc),
      fetchExplorerStats(),
      fetchExplorerBlocks(20),
      fetchDailyTxChart(),
      fetchRecentNetworkTransactions(20),
    ]);

  const rpcHead =
    headResult.status === "fulfilled"
      ? {
          ...headResult.value,
          latestBlockNumber: headResult.value.latestBlockNumber.toString(),
          finalizedBlockNumber:
            headResult.value.finalizedBlockNumber !== null
              ? headResult.value.finalizedBlockNumber.toString()
              : null,
          gasPriceWei: headResult.value.gasPriceWei.toString(),
          difficulty:
            headResult.value.difficulty !== null
              ? headResult.value.difficulty.toString()
              : null,
        }
      : null;

  const rpcError =
    headResult.status === "rejected"
      ? headResult.reason instanceof Error
        ? headResult.reason.message
        : "RPC request failed"
      : null;

  const explorerError =
    statsResult.status === "rejected" && blocksResult.status === "rejected"
      ? "QMS Scan API temporarily unavailable"
      : null;

  const statusCode = rpcHead || statsResult.status === "fulfilled" ? 200 : 503;

  return NextResponse.json(
    {
      rpcHead,
      rpcError,
      explorerStats:
        statsResult.status === "fulfilled" ? statsResult.value : null,
      blocks: blocksResult.status === "fulfilled" ? blocksResult.value : [],
      dailyTransactions:
        chartResult.status === "fulfilled" ? chartResult.value : [],
      recentTransactions:
        txsResult.status === "fulfilled" ? txsResult.value : [],
      explorerError,
      fetchedAt: new Date().toISOString(),
    },
    { status: statusCode }
  );
}
