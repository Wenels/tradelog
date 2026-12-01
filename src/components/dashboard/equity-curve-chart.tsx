"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EquityCurvePoint } from "@/lib/trading/calculations";

type EquityCurveChartProps = {
  data: EquityCurvePoint[];
  startingBalance: number;
};

type EquityTooltipPayload = {
  payload?: EquityCurvePoint;
};

type CustomTooltipProps = {
  active?: boolean;
  payload?: EquityTooltipPayload[];
  mode: "usd" | "r";
};

function EquityTooltip({ active, payload, mode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const pnlColor =
    point.pnlUsd > 0
      ? "text-emerald-400"
      : point.pnlUsd < 0
      ? "text-rose-400"
      : "text-zinc-300";

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <div className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-1">
        <span className="font-medium text-zinc-200">
          #{point.index} · {point.symbol} ({point.direction.toUpperCase()})
        </span>
        <span className="text-zinc-400">{point.dateKey}</span>
      </div>
      <div className="mt-1.5 space-y-1 font-mono">
        <div className="flex justify-between gap-4">
          <span className="text-zinc-400">Trade P&amp;L:</span>
          <span className={pnlColor}>
            {point.pnlUsd > 0 ? "+" : point.pnlUsd < 0 ? "-" : ""}$
            {Math.abs(point.pnlUsd).toFixed(2)}
            {point.rMultiple != null
              ? ` (${point.rMultiple > 0 ? "+" : ""}${point.rMultiple.toFixed(2)}R)`
              : ""}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-zinc-400">
            {mode === "usd" ? "Balance:" : "Cumulative R:"}
          </span>
          <span className="font-semibold text-zinc-100">
            {mode === "usd"
              ? `$${point.balanceUsd.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`
              : `${point.cumulativeR > 0 ? "+" : ""}${point.cumulativeR.toFixed(2)}R`}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-zinc-400">Drawdown:</span>
          <span className="text-rose-400">
            -${point.drawdownUsd.toFixed(2)} ({point.drawdownPercent.toFixed(2)}%)
          </span>
        </div>
      </div>
    </div>
  );
}

function DrawdownTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: EquityTooltipPayload[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="font-medium text-zinc-200">
        {point.dateKey} · {point.symbol}
      </p>
      <p className="mt-1 font-mono text-rose-400">
        Drawdown: -${point.drawdownUsd.toFixed(2)} ({point.drawdownPercent.toFixed(2)}%)
      </p>
    </div>
  );
}

export function EquityCurveChart({
  data,
  startingBalance,
}: EquityCurveChartProps) {
  const [mode, setMode] = useState<"usd" | "r">("usd");

  if (data.length === 0) {
    return null;
  }

  const endBalance = data[data.length - 1]?.balanceUsd ?? startingBalance;
  const isOverallPositive =
    mode === "usd"
      ? endBalance >= startingBalance
      : (data[data.length - 1]?.cumulativeR ?? 0) >= 0;

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Equity Curve &amp; Drawdown
          </h2>
          <p className="text-xs text-zinc-500">
            Ordered by close time ({data.length} closed trade{data.length === 1 ? "" : "s"})
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode("usd")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              mode === "usd"
                ? "bg-emerald-500/20 text-emerald-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Balance ($)
          </button>
          <button
            type="button"
            onClick={() => setMode("r")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              mode === "r"
                ? "bg-emerald-500/20 text-emerald-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Cumulative R
          </button>
        </div>
      </div>

      {/* Main equity line chart */}
      <div className="h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
            <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="dateLabel"
              tick={{ fill: "#71717a", fontSize: 11 }}
              axisLine={{ stroke: "#3f3f46" }}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              domain={["auto", "auto"]}
              tick={{ fill: "#71717a", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={64}
              tickFormatter={(val: number) =>
                mode === "usd" ? `$${val.toLocaleString("en-US")}` : `${val}R`
              }
            />
            <Tooltip content={<EquityTooltip mode={mode} />} />
            <ReferenceLine
              y={mode === "usd" ? startingBalance : 0}
              stroke="#52525b"
              strokeDasharray="4 4"
            />
            <Line
              type="monotone"
              dataKey={mode === "usd" ? "balanceUsd" : "cumulativeR"}
              stroke={isOverallPositive ? "#10b981" : "#f43f5e"}
              strokeWidth={2}
              dot={data.length <= 40 ? { r: 3, fill: "#18181b", strokeWidth: 2 } : false}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Underwater drawdown chart */}
      <div className="mt-4 border-t border-zinc-800/80 pt-3">
        <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Drawdown ($)
        </p>
        <div className="h-32 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
              <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="dateLabel"
                tick={{ fill: "#71717a", fontSize: 10 }}
                axisLine={{ stroke: "#3f3f46" }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={["auto", 0]}
                tick={{ fill: "#71717a", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                width={64}
                tickFormatter={(val: number) =>
                  val === 0 ? "$0" : `-$${Math.abs(val).toFixed(0)}`
                }
              />
              <Tooltip content={<DrawdownTooltip />} />
              <ReferenceLine y={0} stroke="#3f3f46" />
              <Area
                type="monotone"
                dataKey="drawdownNegUsd"
                stroke="#f43f5e"
                fill="#f43f5e"
                fillOpacity={0.2}
                strokeWidth={1.5}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
