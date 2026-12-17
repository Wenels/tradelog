"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { GroupPerformanceMetrics } from "@/lib/trading/calculations";
import { CollapsibleSection } from "@/components/ui/collapsible-section";

type GroupBarTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload?: GroupPerformanceMetrics & { chartValue: number } }>;
  metricLabel: string;
};

function GroupBarTooltip({ active, payload, metricLabel }: GroupBarTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-zinc-100">{item.label}</p>
      <div className="mt-1 space-y-0.5 font-mono">
        <p className="text-zinc-300">
          {metricLabel}:{" "}
          <span
            className={
              item.chartValue > 0
                ? "text-emerald-400"
                : item.chartValue < 0
                ? "text-rose-400"
                : "text-zinc-300"
            }
          >
            {item.averageR != null
              ? `${item.averageR > 0 ? "+" : ""}${item.averageR.toFixed(2)}R`
              : "-"}
          </span>
        </p>
        <p className="text-zinc-400">
          Net P&amp;L: {item.netPnlUsd > 0 ? "+" : item.netPnlUsd < 0 ? "-" : ""}$
          {Math.abs(item.netPnlUsd).toFixed(2)}
        </p>
        <p className="text-zinc-400">
          Win Rate:{" "}
          {item.winRatePercent != null ? `${item.winRatePercent.toFixed(1)}%` : "-"} (
          {item.wins}W / {item.losses}L / {item.breakevens} BE)
        </p>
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

export function GroupPerformanceTable({
  title,
  subtitle,
  rows,
  showAvgRChart = false,
  storageKey,
  defaultOpen = true,
}: {
  title: string;
  subtitle?: string;
  rows: GroupPerformanceMetrics[];
  showAvgRChart?: boolean;
  storageKey?: string;
  defaultOpen?: boolean;
}) {
  const chartData = rows
    .filter((r) => r.count > 0 && r.averageR != null)
    .map((r) => ({
      ...r,
      chartValue: r.averageR ?? 0,
    }));

  const bestRow = rows
    .filter((r) => r.count > 0)
    .reduce<GroupPerformanceMetrics | null>(
      (best, cur) =>
        !best || cur.netPnlUsd > best.netPnlUsd ? cur : best,
      null
    );

  return (
    <CollapsibleSection
      title={title}
      subtitle={subtitle}
      storageKey={storageKey}
      defaultOpen={defaultOpen}
      summary={
        bestRow ? (
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
            Top: {bestRow.label} ({bestRow.netPnlUsd >= 0 ? "+" : "-"}$
            {Math.abs(bestRow.netPnlUsd).toFixed(0)})
          </span>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-zinc-500">
          No closed trades in this breakdown.
        </p>
      ) : (
        <div className="space-y-5">
          {showAvgRChart && chartData.length > 0 && (
            <div className="h-48 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="#27272a"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#a1a1aa", fontSize: 11 }}
                    axisLine={{ stroke: "#3f3f46" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                    tickFormatter={(v: number) => `${v}R`}
                  />
                  <Tooltip content={<GroupBarTooltip metricLabel="Avg R" />} />
                  <ReferenceLine y={0} stroke="#52525b" />
                  <Bar dataKey="chartValue" radius={[6, 6, 0, 0]}>
                    {chartData.map((item) => (
                      <Cell
                        key={item.key}
                        fill={item.chartValue >= 0 ? "#10b981" : "#f43f5e"}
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
                  <th className="py-2 pr-3 text-left font-medium">Group</th>
                  <th className="px-2 py-2 text-right font-medium">Trades</th>
                  <th className="px-2 py-2 text-right font-medium">Win Rate</th>
                  <th className="px-2 py-2 text-right font-medium">Avg R</th>
                  <th className="px-2 py-2 text-right font-medium">Total R</th>
                  <th className="px-2 py-2 text-right font-medium">PF</th>
                  <th className="py-2 pl-2 text-right font-medium">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const isUntagged = row.key === "Untagged";
                  const pfText =
                    row.profitFactor == null
                      ? "-"
                      : row.profitFactor === Infinity
                      ? "∞"
                      : row.profitFactor.toFixed(2);
                  return (
                    <tr
                      key={row.key}
                      className={`border-b border-zinc-800/60 last:border-0 ${
                        isUntagged ? "bg-amber-500/5" : ""
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-medium text-zinc-200">
                        <span className="inline-flex items-center gap-1.5">
                          {row.label}
                          {isUntagged && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                              CSV
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-zinc-300">
                        {row.count}
                        <span className="ml-1 text-[10px] text-zinc-500">
                          ({row.wins}W/{row.losses}L)
                        </span>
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
                            : row.averageR > 0
                            ? "text-emerald-400"
                            : row.averageR < 0
                            ? "text-rose-400"
                            : "text-zinc-300"
                        }`}
                      >
                        {formatSignedR(row.averageR)}
                      </td>
                      <td
                        className={`px-2 py-2.5 text-right font-mono ${
                          row.rSampleCount === 0
                            ? "text-zinc-500"
                            : row.totalR > 0
                            ? "text-emerald-400"
                            : row.totalR < 0
                            ? "text-rose-400"
                            : "text-zinc-300"
                        }`}
                      >
                        {row.rSampleCount > 0 ? formatSignedR(row.totalR) : "-"}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-zinc-300">
                        {pfText}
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </CollapsibleSection>
  );
}
