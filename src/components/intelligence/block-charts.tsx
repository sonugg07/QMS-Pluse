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
  backgroundColor: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: "10px",
  color: "#0B1120",
  fontSize: "12px",
  boxShadow: "0 10px 25px -8px rgba(15, 23, 42, 0.15)",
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="height"
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#CBD5E1" }}
                  />
                  <YAxis
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#CBD5E1" }}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    dataKey="txs"
                    name="Transactions"
                    fill="#0E57EB"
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="height"
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#CBD5E1" }}
                  />
                  <YAxis
                    domain={["auto", "auto"]}
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#CBD5E1" }}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line
                    type="monotone"
                    dataKey="difficulty"
                    name="Difficulty"
                    stroke="#7C3AED"
                    strokeWidth={2}
                    dot={{ r: 2.5, fill: "#7C3AED" }}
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#CBD5E1" }}
                  />
                  <YAxis
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "#CBD5E1" }}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="txs"
                    name="Daily Txs"
                    stroke="#0E57EB"
                    fill="#0E57EB"
                    fillOpacity={0.14}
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
