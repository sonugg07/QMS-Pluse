"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyTxPoint, ExplorerBlockItem } from "@/lib/explorer";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface BlockChartsProps {
  blocks: ExplorerBlockItem[];
  dailyTransactions: DailyTxPoint[];
}

const TOOLTIP_STYLE = {
  backgroundColor: "rgba(16, 23, 41, 0.96)",
  border: "1px solid rgba(134, 101, 247, 0.35)",
  borderRadius: "8px",
  color: "#F1F5FC",
  fontSize: "12px",
};

export function BlockCharts({ blocks, dailyTransactions }: BlockChartsProps) {
  const orderedBlocks = [...blocks].slice(0, 15).reverse();

  const recentBlockSeries = orderedBlocks.map((b) => ({
    height: `#${b.height}`,
    txs: b.transactionsCount,
    gasPct: b.gasUsedPct !== null ? Number(b.gasUsedPct.toFixed(1)) : 0,
  }));

  const difficultySeries = orderedBlocks
    .filter((b) => b.difficulty !== null && Number.isFinite(Number(b.difficulty)))
    .map((b) => ({
      height: `#${b.height}`,
      difficulty: Number(b.difficulty),
    }));

  const dailySeries = dailyTransactions.map((pt) => ({
    date: pt.date.slice(5),
    txs: pt.transactionsCount,
  }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Transactions per Block</CardTitle>
          <CardDescription>
            Live throughput across the latest verified blocks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentBlockSeries.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#94A3B8]">
              No recent block telemetry available.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentBlockSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E2942" />
                  <XAxis
                    dataKey="height"
                    tick={{ fill: "#94A3B8", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#24324F" }}
                  />
                  <YAxis
                    tick={{ fill: "#94A3B8", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#24324F" }}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    dataKey="txs"
                    name="Transactions"
                    fill="#36C5D9"
                    radius={[4, 4, 0, 0]}
                    animationDuration={450}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Difficulty History</CardTitle>
          <CardDescription>
            Block difficulty reported across recent verified blocks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {difficultySeries.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#94A3B8]">
              Difficulty history unavailable for current blocks.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={difficultySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E2942" />
                  <XAxis
                    dataKey="height"
                    tick={{ fill: "#94A3B8", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#24324F" }}
                  />
                  <YAxis
                    domain={["auto", "auto"]}
                    tick={{ fill: "#94A3B8", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#24324F" }}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line
                    type="monotone"
                    dataKey="difficulty"
                    name="Difficulty"
                    stroke="#A78BFA"
                    strokeWidth={2}
                    dot={{ r: 2.5, fill: "#A78BFA" }}
                    activeDot={{ r: 4 }}
                    animationDuration={450}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Historical Daily Transactions</CardTitle>
          <CardDescription>
            Verified daily volume from QMS Scan historical chart data.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {dailySeries.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#94A3B8]">
              Historical transaction series unavailable from explorer API.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E2942" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#94A3B8", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#24324F" }}
                  />
                  <YAxis
                    tick={{ fill: "#94A3B8", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#24324F" }}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="txs"
                    name="Daily Txs"
                    stroke="#8665F7"
                    fill="#8665F7"
                    fillOpacity={0.2}
                    strokeWidth={2}
                    animationDuration={450}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
