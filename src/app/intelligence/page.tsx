"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Blocks,
  Clock,
  Coins,
  Cpu,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { getExplorerBlockUrl, QMS_TESTNET } from "@/config/network";
import type {
  DailyTxPoint,
  ExplorerBlockItem,
  ExplorerStats,
} from "@/lib/explorer";
import {
  formatDurationMs,
  formatQms,
  formatRelativeTime,
} from "@/lib/format";
import { truncateHex } from "@/lib/utils";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MetricCard } from "@/components/dashboard/metric-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { BlockCharts } from "@/components/intelligence/block-charts";
import { useToast } from "@/components/ui/toast";
import { FeatureHelpStrip } from "@/components/help/feature-help-strip";

interface IntelligenceApiResponse {
  rpcHead: {
    latestBlockNumber: string;
    finalizedBlockNumber: string | null;
    finalityLagBlocks: number | null;
    gasPriceWei: string;
    activeRpcUrl: string;
    usedBackup: boolean;
    latencyMs: number;
    fetchedAt: string;
  } | null;
  rpcError: string | null;
  explorerStats: ExplorerStats | null;
  blocks: ExplorerBlockItem[];
  dailyTransactions: DailyTxPoint[];
  explorerError: string | null;
  fetchedAt: string;
}

export default function IntelligencePage() {
  const { backupRpcUrl, head } = useQmsPulse();
  const { pushToast } = useToast();
  const [data, setData] = useState<IntelligenceApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<ExplorerBlockItem | null>(
    null
  );

  const loadIntelligence = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const query = backupRpcUrl
          ? `?backupRpc=${encodeURIComponent(backupRpcUrl)}`
          : "";
        const res = await fetch(`/api/network/intelligence${query}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as IntelligenceApiResponse;
        if (!res.ok) {
          throw new Error(
            json.rpcError || json.explorerError || "Network intelligence unavailable."
          );
        }
        setData(json);
        setErrorMsg(null);
        setSelectedBlock((prev) => {
          if (prev && json.blocks.some((b) => b.height === prev.height)) {
            return json.blocks.find((b) => b.height === prev.height) ?? prev;
          }
          return json.blocks[0] ?? null;
        });
        if (manual) {
          pushToast({
            title: "Block intelligence updated",
            description: `Synced ${json.blocks.length} latest blocks.`,
            variant: "success",
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Failed to fetch QMS network intelligence.";
        setErrorMsg(msg);
        if (manual) {
          pushToast({
            title: "Refresh failed",
            description: msg,
            variant: "error",
          });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [backupRpcUrl, pushToast]
  );

  useEffect(() => {
    void loadIntelligence(false);
    const timer = setInterval(() => {
      void loadIntelligence(false);
    }, 20_000);
    return () => clearInterval(timer);
  }, [loadIntelligence]);

  const latestHeightNum = head
    ? Number(head.latestBlockNumber)
    : data?.rpcHead?.latestBlockNumber
      ? Number(data.rpcHead.latestBlockNumber)
      : data?.blocks[0]
        ? data.blocks[0].height
        : null;

  const finalizedHeightNum =
    head?.finalizedBlockNumber !== null && head?.finalizedBlockNumber !== undefined
      ? Number(head.finalizedBlockNumber)
      : data?.rpcHead?.finalizedBlockNumber
        ? Number(data.rpcHead.finalizedBlockNumber)
        : data?.explorerStats?.finalizedBlockNumber ?? null;

  const avgBlockMs = data?.explorerStats?.averageBlockTimeMs ?? null;
  const finalityLag =
    latestHeightNum !== null && finalizedHeightNum !== null
      ? Math.max(0, latestHeightNum - finalizedHeightNum)
      : null;
  const estimatedFinalityMs =
    avgBlockMs !== null && finalityLag !== null
      ? avgBlockMs * Math.max(1, finalityLag)
      : null;

  const latestBlock = selectedBlock ?? data?.blocks[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
            Block Intelligence
          </h2>
          <p className="text-sm text-slate-600">
            Live {QMS_TESTNET.name} telemetry, rewards, difficulty history,
            finality analytics, and consensus details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-[11px]">
            Updated {formatRelativeTime(data?.fetchedAt)}
          </Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadIntelligence(true)}
            disabled={refreshing}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {errorMsg || data?.rpcError || data?.explorerError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg || data?.rpcError || data?.explorerError}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Latest Block Height"
          value="—"
          numericValue={latestHeightNum}
          numericPrefix="#"
          loading={loading && latestHeightNum === null}
          statusLabel={
            data?.rpcHead
              ? `RPC ${data.rpcHead.usedBackup ? "Backup" : "Primary"} (${data.rpcHead.latencyMs} ms)`
              : "Explorer fallback"
          }
          statusVariant={data?.rpcHead ? "cyan" : "outline"}
          icon={<Blocks className="h-4 w-4" aria-hidden="true" />}
        />

        <MetricCard
          title="Finality Analytics"
          value="—"
          numericValue={finalizedHeightNum}
          numericPrefix="#"
          loading={loading && finalizedHeightNum === null}
          statusLabel={
            finalityLag !== null && estimatedFinalityMs !== null
              ? `${finalityLag} block lag (~${formatDurationMs(estimatedFinalityMs)})`
              : "Finality data unavailable"
          }
          statusVariant={finalizedHeightNum !== null ? "success" : "outline"}
          icon={<Clock className="h-4 w-4" aria-hidden="true" />}
        />

        <MetricCard
          title="Latest Block Reward"
          value={
            latestBlock?.totalRewardWei
              ? formatQms(latestBlock.totalRewardWei, 4)
              : "—"
          }
          loading={loading && !latestBlock}
          unit={QMS_TESTNET.nativeCurrency.symbol}
          statusLabel={
            avgBlockMs !== null
              ? `Avg block time ${formatDurationMs(avgBlockMs)}`
              : "Block reward from QMS Scan"
          }
          statusVariant={latestBlock?.totalRewardWei ? "secondary" : "outline"}
          icon={<Coins className="h-4 w-4" aria-hidden="true" />}
        />

        <MetricCard
          title="Mining Difficulty"
          value="—"
          numericValue={
            latestBlock?.difficulty ? Number(latestBlock.difficulty) : null
          }
          loading={loading && !latestBlock}
          statusLabel={
            data?.explorerStats?.transactionsToday !== null &&
            data?.explorerStats?.transactionsToday !== undefined
              ? `${data.explorerStats.transactionsToday.toLocaleString("en-US")} txs today`
              : "Difficulty unavailable"
          }
          statusVariant={latestBlock?.difficulty ? "secondary" : "outline"}
          icon={<Cpu className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      {loading && (!data || data.blocks.length === 0) ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      ) : (
        <BlockCharts
          blocks={data?.blocks ?? []}
          dailyTransactions={data?.dailyTransactions ?? []}
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Latest Blocks</CardTitle>
            <CardDescription>
              Select any block to inspect reward breakdown and consensus work
              fields.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading && (!data || data.blocks.length === 0) ? (
              <div className="space-y-2.5">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : !data || data.blocks.length === 0 ? (
              <EmptyState
                icon={<Blocks className="h-5 w-5" aria-hidden="true" />}
                title="No blocks loaded"
                description="Unable to reach QMS Scan block index. Check network status and retry."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Height</TableHead>
                    <TableHead>Age</TableHead>
                    <TableHead>Txs</TableHead>
                    <TableHead>Reward</TableHead>
                    <TableHead>Difficulty</TableHead>
                    <TableHead>Finality</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.blocks.map((block) => {
                    const isSelected = latestBlock?.height === block.height;
                    return (
                      <TableRow
                        key={block.hash || block.height}
                        onClick={() => setSelectedBlock(block)}
                        className={`cursor-pointer ${
                          isSelected ? "bg-[#0D58F2]/[0.06]" : ""
                        }`}
                      >
                        <TableCell className="font-mono text-xs">
                          <a
                            href={getExplorerBlockUrl(block.height)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-semibold text-[#0D58F2] hover:underline"
                          >
                            <span>#{block.height.toLocaleString("en-US")}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatRelativeTime(block.timestamp)}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-[#0F172A]">
                          {block.transactionsCount}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-[#0F172A]">
                          {block.totalRewardWei
                            ? `${formatQms(block.totalRewardWei, 3)} QMS`
                            : "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-[#0F172A]">
                          {block.difficulty ?? "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              block.finality === "finalized"
                                ? "success"
                                : "outline"
                            }
                            className="text-[10px]"
                          >
                            {block.finality}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {latestBlock
                ? `Block #${latestBlock.height.toLocaleString("en-US")} Breakdown`
                : "Block & Useful-Work Inspector"}
            </CardTitle>
            <CardDescription>
              Reward distribution and consensus metadata.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading && !latestBlock ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
            ) : !latestBlock ? (
              <p className="text-xs text-slate-500">
                Select a block from the table to inspect its details.
              </p>
            ) : (
              <>
                <dl className="space-y-2 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Validator / Miner</dt>
                    <dd className="font-mono text-[#0F172A]">
                      {latestBlock.minerAddress
                        ? truncateHex(latestBlock.minerAddress)
                        : "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Nonce</dt>
                    <dd className="font-mono text-[#0F172A]">
                      {latestBlock.nonce ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Difficulty</dt>
                    <dd className="font-mono text-[#0F172A]">
                      {latestBlock.difficulty ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Gas Used</dt>
                    <dd className="font-mono text-[#0F172A]">
                      {latestBlock.gasUsedPct !== null
                        ? `${latestBlock.gasUsedPct.toFixed(1)}%`
                        : "—"}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Reward Distribution
                  </h4>
                  {latestBlock.rewardBreakdown ? (
                    <dl className="space-y-1.5 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Miner Reward</dt>
                        <dd className="font-mono text-[#0F172A]">
                          {formatQms(latestBlock.rewardBreakdown.miner, 4)} QMS
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Finalization Proof</dt>
                        <dd className="font-mono text-[#0F172A]">
                          {formatQms(
                            latestBlock.rewardBreakdown.finalizationProof,
                            4
                          )}{" "}
                          QMS
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Finalization</dt>
                        <dd className="font-mono text-[#0F172A]">
                          {formatQms(
                            latestBlock.rewardBreakdown.finalization,
                            4
                          )}{" "}
                          QMS
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Burnt Share</dt>
                        <dd className="font-mono text-[#0F172A]">
                          {formatQms(latestBlock.rewardBreakdown.burnt, 4)} QMS
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Reward breakdown not reported for this block.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 rounded-xl border border-dashed border-slate-300 bg-[#F8FAFF] p-3">
                  <h4 className="text-xs font-semibold text-[#0F172A]">
                    Useful-Work Problem &amp; Winning Solution
                  </h4>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Public QMS Testnet RPC (<code>eth_*</code>) and QMS Scan v2
                    APIs expose block difficulty, nonce, miner, and
                    finalization-proof rewards shown above, but do not publish
                    external useful-work problem payloads or winning solution
                    artifacts.
                  </p>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <FeatureHelpStrip featureIds={["intelligence"]} />
    </div>
  );
}
