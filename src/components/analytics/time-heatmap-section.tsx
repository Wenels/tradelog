"use client";

import { useMemo, useState } from "react";
import { Clock } from "lucide-react";
import {
  buildTimeHeatmap,
  type ClosedAnalyticsTrade,
  type HeatmapCell,
} from "@/lib/trading/calculations";

type TimeHeatmapSectionProps = {
  closedTrades: ClosedAnalyticsTrade[];
  timezone: string;
  breakevenThresholdUsd: number;
};

function getHeatColorClass(cell: HeatmapCell, maxAbs: number): string {
  if (cell.count === 0) {
    return "border-zinc-900 bg-zinc-950/50 text-zinc-700";
  }
  if (cell.netPnlUsd === 0) {
    return "border-zinc-700 bg-zinc-800/80 text-zinc-200";
  }
  const ratio = maxAbs > 0 ? Math.abs(cell.netPnlUsd) / maxAbs : 1;
  if (cell.netPnlUsd > 0) {
    if (ratio >= 0.65) return "border-emerald-500/60 bg-emerald-500/35 text-emerald-100";
    if (ratio >= 0.3) return "border-emerald-500/40 bg-emerald-500/20 text-emerald-200";
    return "border-emerald-500/25 bg-emerald-500/10 text-emerald-300";
  }
  if (ratio >= 0.65) return "border-rose-500/60 bg-rose-500/35 text-rose-100";
  if (ratio >= 0.3) return "border-rose-500/40 bg-rose-500/20 text-rose-200";
  return "border-rose-500/25 bg-rose-500/10 text-rose-300";
}

function formatCompactSigned(v: number): string {
  const abs = Math.abs(v);
  const num = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : abs.toFixed(0);
  if (v > 0) return `+${num}`;
  if (v < 0) return `-${num}`;
  return "0";
}

function formatSignedUsd(v: number): string {
  const abs = Math.abs(v).toFixed(2);
  if (v > 0) return `+$${abs}`;
  if (v < 0) return `-$${abs}`;
  return `$${abs}`;
}

export function TimeHeatmapSection({
  closedTrades,
  timezone,
  breakevenThresholdUsd,
}: TimeHeatmapSectionProps) {
  const [timeSource, setTimeSource] = useState<"open_time" | "close_time">("open_time");

  const heatmap = useMemo(
    () =>
      buildTimeHeatmap(closedTrades, {
        timezone,
        timeSource,
        breakevenThresholdUsd,
      }),
    [closedTrades, timezone, timeSource, breakevenThresholdUsd]
  );

  const activeHours = useMemo(
    () => heatmap.byHour.filter((h) => h.count > 0),
    [heatmap.byHour]
  );

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-emerald-400" />
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Day of Week &amp; Hour of Day Heatmap
            </h3>
            <p className="text-xs text-zinc-500">
              Local timezone: {timezone} · Shows net P&amp;L and trade count per slot
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTimeSource("open_time")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              timeSource === "open_time"
                ? "bg-emerald-500/20 text-emerald-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Entry Time
          </button>
          <button
            type="button"
            onClick={() => setTimeSource("close_time")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              timeSource === "close_time"
                ? "bg-emerald-500/20 text-emerald-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Close Time
          </button>
        </div>
      </div>

      {/* Day of week summary cards */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {heatmap.byWeekday.map((day) => (
          <div
            key={day.label}
            className={`rounded-lg border p-2.5 text-xs ${
              day.count === 0
                ? "border-zinc-800/70 bg-zinc-950/40 text-zinc-500"
                : day.netPnlUsd > 0
                ? "border-emerald-500/30 bg-emerald-500/10"
                : day.netPnlUsd < 0
                ? "border-rose-500/30 bg-rose-500/10"
                : "border-zinc-700 bg-zinc-800/60"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-200">{day.label}</span>
              <span className="font-mono text-[10px] text-zinc-400">
                {day.count}t
              </span>
            </div>
            <p
              className={`mt-1 font-mono text-sm font-bold ${
                day.count === 0
                  ? "text-zinc-600"
                  : day.netPnlUsd > 0
                  ? "text-emerald-400"
                  : day.netPnlUsd < 0
                  ? "text-rose-400"
                  : "text-zinc-300"
              }`}
            >
              {day.count > 0 ? formatSignedUsd(day.netPnlUsd) : "-"}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-zinc-400">
              {day.winRatePercent != null ? `${day.winRatePercent.toFixed(0)}% WR` : "-"} ·{" "}
              {day.averageR != null
                ? `${day.averageR > 0 ? "+" : ""}${day.averageR.toFixed(2)}R`
                : "-"}
            </p>
          </div>
        ))}
      </div>

      {/* 7x24 Day x Hour matrix */}
      <div className="mt-5 overflow-x-auto">
        <div className="min-w-[760px] space-y-1">
          <div className="grid grid-cols-[52px_repeat(24,minmax(0,1fr))] gap-1 text-center text-[10px] font-mono text-zinc-500">
            <div />
            {heatmap.byHour.map((h) => (
              <div key={h.hour}>{String(h.hour).padStart(2, "0")}</div>
            ))}
          </div>

          {heatmap.matrix.map((row, dayIdx) => (
            <div
              key={heatmap.byWeekday[dayIdx].label}
              className="grid grid-cols-[52px_repeat(24,minmax(0,1fr))] items-center gap-1"
            >
              <span className="text-xs font-medium text-zinc-400">
                {heatmap.byWeekday[dayIdx].label}
              </span>
              {row.map((cell) => (
                <div
                  key={`${cell.dayIndex}-${cell.hour}`}
                  title={
                    cell.count === 0
                      ? `${heatmap.byWeekday[dayIdx].label} ${String(cell.hour).padStart(2, "0")}:00 — No trades`
                      : `${heatmap.byWeekday[dayIdx].label} ${String(cell.hour).padStart(2, "0")}:00 (${timezone}): ${cell.count} trade(s), ${formatSignedUsd(cell.netPnlUsd)}, ${cell.wins}W/${cell.losses}L`
                  }
                  className={`flex h-9 flex-col items-center justify-center rounded border font-mono text-[9px] leading-tight ${getHeatColorClass(
                    cell,
                    heatmap.maxAbsCellPnlUsd
                  )}`}
                >
                  {cell.count > 0 ? (
                    <>
                      <span className="font-bold">
                        {formatCompactSigned(cell.netPnlUsd)}
                      </span>
                      <span className="opacity-75">{cell.count}t</span>
                    </>
                  ) : (
                    <span>·</span>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Active hour summary chips */}
      {activeHours.length > 0 && (
        <div className="mt-4 border-t border-zinc-800/80 pt-3">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Active Hours ({timezone})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {activeHours.map((h) => (
              <span
                key={h.hour}
                className={`rounded-md border px-2 py-1 font-mono text-[11px] ${
                  h.netPnlUsd > 0
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : h.netPnlUsd < 0
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                    : "border-zinc-700 bg-zinc-800 text-zinc-300"
                }`}
              >
                {h.label} · {h.count}t · {formatSignedUsd(h.netPnlUsd)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
