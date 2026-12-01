"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Brain, Flame } from "lucide-react";
import type {
  AfterLossesBucketRow,
  GroupPerformanceMetrics,
  MentalStateAnalysis,
  MentalStateTrendPoint,
} from "@/lib/trading/calculations";
import { GroupPerformanceTable } from "@/components/analytics/group-performance-section";

type MistakeTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload?: GroupPerformanceMetrics }>;
};

function MistakeCostTooltip({ active, payload }: MistakeTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-zinc-100">{item.label}</p>
      <div className="mt-1 space-y-0.5 font-mono">
        <p className={item.totalR >= 0 ? "text-emerald-400" : "text-rose-400"}>
          Total R: {item.totalR > 0 ? "+" : ""}
          {item.totalR.toFixed(2)}R
        </p>
        <p className="text-zinc-300">
          Net P&amp;L: {item.netPnlUsd > 0 ? "+" : item.netPnlUsd < 0 ? "-" : ""}$
          {Math.abs(item.netPnlUsd).toFixed(2)}
        </p>
        <p className="text-zinc-400">
          {item.count} trade{item.count === 1 ? "" : "s"}
        </p>
      </div>
    </div>
  );
}

type MentalTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload?: MentalStateTrendPoint }>;
};

function MentalTrendTooltip({ active, payload }: MentalTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-zinc-100">
        #{pt.index} · {pt.symbol} · {pt.dateKey}
      </p>
      <div className="mt-1 space-y-0.5 font-mono">
        <p className="text-sky-300">Mental State: {pt.mentalState} / 5</p>
        <p className={pt.pnlUsd >= 0 ? "text-emerald-400" : "text-rose-400"}>
          P&amp;L: {pt.pnlUsd > 0 ? "+" : pt.pnlUsd < 0 ? "-" : ""}$
          {Math.abs(pt.pnlUsd).toFixed(2)}
          {pt.rMultiple != null
            ? ` (${pt.rMultiple > 0 ? "+" : ""}${pt.rMultiple.toFixed(2)}R)`
            : ""}
        </p>
        {pt.hadMistake && (
          <p className="text-amber-300">Tagged with mistake(s)</p>
        )}
      </div>
    </div>
  );
}

function formatSignedUsd(v: number): string {
  const abs = Math.abs(v).toFixed(2);
  if (v > 0) return `+$${abs}`;
  if (v < 0) return `-$${abs}`;
  return `$${abs}`;
}

function formatSignedR(v: number | null): string {
  if (v == null) return "-";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}R`;
}

export function PsychologyAnalyticsSection({
  emotionsBefore,
  mistakeCosts,
  afterLosses,
  mentalState,
}: {
  emotionsBefore: GroupPerformanceMetrics[];
  mistakeCosts: {
    byMistake: GroupPerformanceMetrics[];
    cleanTradesCount: number;
    mistakeTradesCount: number;
    cleanMetrics: GroupPerformanceMetrics;
    mistakeMetrics: GroupPerformanceMetrics;
  };
  afterLosses: AfterLossesBucketRow[];
  mentalState: MentalStateAnalysis;
}) {
  const mistakeChartData = mistakeCosts.byMistake.filter((m) => m.rSampleCount > 0);

  return (
    <div className="space-y-6">
      {/* Clean vs Mistakes Summary */}
      <GroupPerformanceTable
        title="Clean Execution vs Trades With Mistakes"
        subtitle="Shows the exact R-multiple and dollar cost of breaking rules or making execution errors"
        rows={[mistakeCosts.cleanMetrics, mistakeCosts.mistakeMetrics]}
        showAvgRChart
      />

      {/* Emotions Before Entry & Mistake Costs */}
      <div className="grid gap-4 lg:grid-cols-2">
        <GroupPerformanceTable
          title="Performance by Emotion Before Entry"
          subtitle="Win rate and Average R grouped by your pre-trade emotional tags"
          rows={emotionsBefore}
          showAvgRChart
        />

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-4 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Total R Cost by Mistake Tag
              </h3>
              <p className="text-xs text-zinc-500">
                Ranked by most R lost — focus your next rule on the top offender
              </p>
            </div>
          </div>

          {mistakeCosts.byMistake.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">
              No mistake tags recorded on closed trades in this range.
            </p>
          ) : (
            <div className="space-y-4">
              {mistakeChartData.length > 0 && (
                <div className="h-48 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={mistakeChartData}
                      margin={{ top: 8, right: 12, left: 0, bottom: 16 }}
                    >
                      <CartesianGrid
                        stroke="#27272a"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: "#a1a1aa", fontSize: 10 }}
                        axisLine={{ stroke: "#3f3f46" }}
                        tickLine={false}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                        height={44}
                      />
                      <YAxis
                        tick={{ fill: "#71717a", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={46}
                        tickFormatter={(v: number) => `${v}R`}
                      />
                      <Tooltip content={<MistakeCostTooltip />} />
                      <ReferenceLine y={0} stroke="#52525b" />
                      <Bar dataKey="totalR" radius={[6, 6, 0, 0]}>
                        {mistakeChartData.map((entry) => (
                          <Cell
                            key={entry.key}
                            fill={entry.totalR >= 0 ? "#10b981" : "#f43f5e"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 text-zinc-500">
                      <th className="py-2 pr-3 text-left font-medium">Mistake</th>
                      <th className="px-2 py-2 text-right font-medium">Count</th>
                      <th className="px-2 py-2 text-right font-medium">WR</th>
                      <th className="px-2 py-2 text-right font-medium">Total R</th>
                      <th className="py-2 pl-2 text-right font-medium">Net P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mistakeCosts.byMistake.map((row) => (
                      <tr
                        key={row.key}
                        className="border-b border-zinc-800/60 last:border-0"
                      >
                        <td className="py-2 pr-3 font-medium text-rose-200">
                          {row.label}
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-zinc-300">
                          {row.count}
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-zinc-300">
                          {row.winRatePercent != null
                            ? `${row.winRatePercent.toFixed(0)}%`
                            : "-"}
                        </td>
                        <td
                          className={`px-2 py-2 text-right font-mono font-semibold ${
                            row.totalR > 0
                              ? "text-emerald-400"
                              : row.totalR < 0
                              ? "text-rose-400"
                              : "text-zinc-300"
                          }`}
                        >
                          {row.rSampleCount > 0 ? formatSignedR(row.totalR) : "-"}
                        </td>
                        <td
                          className={`py-2 pl-2 text-right font-mono font-semibold ${
                            row.netPnlUsd > 0
                              ? "text-emerald-400"
                              : row.netPnlUsd < 0
                              ? "text-rose-400"
                              : "text-zinc-300"
                          }`}
                        >
                          {formatSignedUsd(row.netPnlUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Performance After Consecutive Losses */}
      <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
        <div className="mb-4 flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-400" />
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Performance After Consecutive Losses (Tilt / Revenge Check)
            </h3>
            <p className="text-xs text-zinc-500">
              Compares trades taken right after wins/BE vs 1 loss vs 2+ losses in a row
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-500">
                <th className="py-2 pr-3 text-left font-medium">Prior State</th>
                <th className="px-2 py-2 text-right font-medium">Trades</th>
                <th className="px-2 py-2 text-right font-medium">Win Rate</th>
                <th className="px-2 py-2 text-right font-medium">Avg R</th>
                <th className="px-2 py-2 text-right font-medium">Total R</th>
                <th className="px-2 py-2 text-right font-medium">Mistake Rate</th>
                <th className="px-2 py-2 text-right font-medium">Broke Plan</th>
                <th className="py-2 pl-2 text-right font-medium">Net P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              {afterLosses.map((row) => (
                <tr
                  key={row.key}
                  className={`border-b border-zinc-800/60 last:border-0 ${
                    row.key === "two_plus" && row.count > 0 ? "bg-rose-500/5" : ""
                  }`}
                >
                  <td className="py-2.5 pr-3 font-medium text-zinc-200">
                    {row.label}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-zinc-300">
                    {row.count}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-zinc-200">
                    {row.winRatePercent != null
                      ? `${row.winRatePercent.toFixed(1)}%`
                      : "-"}
                  </td>
                  <td
                    className={`px-2 py-2.5 text-right font-mono font-semibold ${
                      row.averageR == null
                        ? "text-zinc-500"
                        : row.averageR >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }`}
                  >
                    {formatSignedR(row.averageR)}
                  </td>
                  <td
                    className={`px-2 py-2.5 text-right font-mono ${
                      row.rSampleCount === 0
                        ? "text-zinc-500"
                        : row.totalR >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }`}
                  >
                    {row.rSampleCount > 0 ? formatSignedR(row.totalR) : "-"}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-amber-300">
                    {row.mistakeRatePercent != null
                      ? `${row.mistakeRatePercent.toFixed(0)}%`
                      : "-"}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-rose-300">
                    {row.brokePlanCount}
                  </td>
                  <td
                    className={`py-2.5 pl-2 text-right font-mono font-semibold ${
                      row.netPnlUsd > 0
                        ? "text-emerald-400"
                        : row.netPnlUsd < 0
                        ? "text-rose-400"
                        : "text-zinc-300"
                    }`}
                  >
                    {formatSignedUsd(row.netPnlUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mental State Before (1-5) & Trend Over Time */}
      <section className="grid gap-4 lg:grid-cols-2">
        <GroupPerformanceTable
          title="Performance by Mental State Before Entry (1–5)"
          subtitle="1 = Calm & Focused · 5 = Anxious / Impatient"
          rows={mentalState.byLevel}
        />

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-4 flex items-center gap-2">
            <Brain className="h-4 w-4 text-sky-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Mental State Trend Over Time
              </h3>
              <p className="text-xs text-zinc-500">
                Avg: {mentalState.avgMentalState ?? "-"} · Calm (1–2) WR:{" "}
                {mentalState.calmWinRatePercent != null
                  ? `${mentalState.calmWinRatePercent.toFixed(1)}%`
                  : "-"}{" "}
                · Stressed (4–5) WR:{" "}
                {mentalState.stressedWinRatePercent != null
                  ? `${mentalState.stressedWinRatePercent.toFixed(1)}%`
                  : "-"}
              </p>
            </div>
          </div>

          {mentalState.trend.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">
              No trades with a mental state score (1–5) recorded yet.
            </p>
          ) : (
            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={mentalState.trend}
                  margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="#27272a"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="dateKey"
                    tick={{ fill: "#71717a", fontSize: 10 }}
                    axisLine={{ stroke: "#3f3f46" }}
                    tickLine={false}
                    minTickGap={20}
                  />
                  <YAxis
                    domain={[1, 5]}
                    ticks={[1, 2, 3, 4, 5]}
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={32}
                  />
                  <Tooltip content={<MentalTrendTooltip />} />
                  <ReferenceLine y={3} stroke="#52525b" strokeDasharray="4 4" />
                  <Line
                    type="monotone"
                    dataKey="mentalState"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: "#18181b", strokeWidth: 2 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
