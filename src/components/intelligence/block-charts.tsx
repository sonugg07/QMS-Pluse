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
  border: "1px solid #DCE3F0",
  borderRadius: "10px",
  color: "#0F172A",
  fontSize: "12px",
  boxShadow: "0 10px 25px -10px rgba(13, 88, 242, 0.18)",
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
            <p className="py-12 text-center text-xs text-slate-500">
              No recent block telemetry available.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentBlockSeries} margin={{ left: 0, right: 8 }}>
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
                    width={42}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    dataKey="txs"
                    name="Transactions"
                    fill="#0D58F2"
                    radius={[5, 5, 0, 0]}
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
            <p className="py-12 text-center text-xs text-slate-500">
              Difficulty history unavailable for current blocks.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={difficultySeries} margin={{ left: 4, right: 8 }}>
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
                    width={52}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                    }
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line
                    type="monotone"
                    dataKey="difficulty"
                    name="Difficulty"
                    stroke="#6D5DF6"
                    strokeWidth={2.2}
                    dot={{ r: 2.5, fill: "#6D5DF6" }}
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
            <p className="py-12 text-center text-xs text-slate-500">
              Historical transaction series unavailable from explorer API.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries} margin={{ left: 4, right: 8 }}>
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
                    width={52}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                    }
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="txs"
                    name="Daily Txs"
                    stroke="#0D58F2"
                    fill="#0D58F2"
                    fillOpacity={0.14}
                    strokeWidth={2.2}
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
