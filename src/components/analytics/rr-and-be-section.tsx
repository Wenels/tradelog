"use client";

import Link from "next/link";
import {
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, ShieldAlert, Target } from "lucide-react";
import type {
  BreakevenCostSummary,
  PlannedVsAchievedPoint,
  PlannedVsAchievedSummary,
} from "@/lib/trading/calculations";
import { CollapsibleSection } from "@/components/ui/collapsible-section";

type ScatterTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload?: PlannedVsAchievedPoint }>;
};

function RRScatterTooltip({ active, payload }: ScatterTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-zinc-100">
        {pt.symbol} ({pt.direction.toUpperCase()}) · {pt.dateKey}
      </p>
      <p className="text-[11px] text-zinc-400">{pt.entryType}</p>
      <div className="mt-1 space-y-0.5 font-mono">
        <p className="text-sky-300">Planned R:R: {pt.plannedRR.toFixed(2)}R</p>
        <p className={pt.achievedR >= 0 ? "text-emerald-400" : "text-rose-400"}>
          Achieved R: {pt.achievedR > 0 ? "+" : ""}
          {pt.achievedR.toFixed(2)}R
        </p>
        <p className="text-zinc-300">
          P&amp;L: {pt.pnlUsd > 0 ? "+" : pt.pnlUsd < 0 ? "-" : ""}$
          {Math.abs(pt.pnlUsd).toFixed(2)}
        </p>
      </div>
    </div>
  );
}

function formatSignedUsd(v: number | null): string {
  if (v == null) return "-";
  const abs = Math.abs(v).toFixed(2);
  if (v > 0) return `+$${abs}`;
  if (v < 0) return `-$${abs}`;
  return `$${abs}`;
}

function formatSignedR(v: number | null): string {
  if (v == null) return "-";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}R`;
}

export function RRAndBeSection({
  rrSummary,
  beCost,
}: {
  rrSummary: PlannedVsAchievedSummary;
  beCost: BreakevenCostSummary;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Planned R:R vs Achieved R */}
      <CollapsibleSection
        title="Planned R:R vs Achieved R"
        subtitle="Compares SL-to-TP planned multiple against realized R-multiple"
        icon={<Target className="h-4 w-4 text-sky-400" />}
        storageKey="tradelog:analytics:rr"
        defaultOpen
        summary={
          rrSummary.capturePercent != null ? (
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {rrSummary.capturePercent.toFixed(0)}% capture
            </span>
          ) : undefined
        }
      >

        {rrSummary.count === 0 ? (
          <p className="py-10 text-center text-xs text-zinc-500">
            No closed trades have SL, TP, and Risk ($) recorded yet.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Avg Planned
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-sky-300">
                  {rrSummary.avgPlannedRR != null
                    ? `${rrSummary.avgPlannedRR.toFixed(2)}R`
                    : "-"}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Avg Achieved
                </p>
                <p
                  className={`mt-0.5 font-mono text-sm font-bold ${
                    (rrSummary.avgAchievedR ?? 0) >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {formatSignedR(rrSummary.avgAchievedR)}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Gap (Real - Plan)
                </p>
                <p
                  className={`mt-0.5 font-mono text-sm font-bold ${
                    (rrSummary.avgDiffR ?? 0) >= 0
                      ? "text-emerald-400"
                      : "text-amber-300"
                  }`}
                >
                  {formatSignedR(rrSummary.avgDiffR)}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  R Capture
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-zinc-100">
                  {rrSummary.capturePercent != null
                    ? `${rrSummary.capturePercent.toFixed(1)}%`
                    : "-"}
                </p>
              </div>
            </div>

            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="plannedRR"
                    name="Planned R:R"
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={{ stroke: "#3f3f46" }}
                    tickLine={false}
                    tickFormatter={(v: number) => `${v}R`}
                  />
                  <YAxis
                    type="number"
                    dataKey="achievedR"
                    name="Achieved R"
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    tickFormatter={(v: number) => `${v}R`}
                  />
                  <ReferenceLine y={0} stroke="#52525b" />
                  <Tooltip content={<RRScatterTooltip />} />
                  <Scatter data={rrSummary.points}>
                    {rrSummary.points.map((pt) => (
                      <Cell
                        key={pt.id}
                        fill={pt.achievedR >= 0 ? "#10b981" : "#f43f5e"}
                      />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </CollapsibleSection>

      {/* Breakeven Hit -> Reached TP Cost Tracker */}
      <CollapsibleSection
        title="BE Hit → Price Later Reached TP Cost Tracker"
        subtitle="Measures whether moving SL to breakeven at +100 pips cuts off winners"
        icon={<ShieldAlert className="h-4 w-4 text-amber-400" />}
        storageKey="tradelog:analytics:be-cost"
        defaultOpen
        summary={
          beCost.totalBeHitCount > 0 ? (
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {beCost.reachedTpCount}/{beCost.totalBeHitCount} reached TP
            </span>
          ) : undefined
        }
      >

        {beCost.totalBeHitCount === 0 ? (
          <p className="py-10 text-center text-xs text-zinc-500">
            No closed trades marked as &ldquo;BE hit&rdquo; in this range yet.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  BE Hit Trades
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-zinc-100">
                  {beCost.totalBeHitCount}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Still Hit TP
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-amber-300">
                  {beCost.reachedTpCount} (
                  {beCost.reachedTpRatePercent != null
                    ? `${beCost.reachedTpRatePercent.toFixed(0)}%`
                    : "0%"}
                  )
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Actual Captured
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-zinc-200">
                  {formatSignedUsd(beCost.actualNetPnlUsd)}
                </p>
                <p className="font-mono text-[10px] text-zinc-500">
                  {formatSignedR(beCost.actualTotalR)}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Est. Missed Potential
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-rose-400">
                  {beCost.missedPnlUsd != null
                    ? formatSignedUsd(beCost.missedPnlUsd)
                    : "-"}
                </p>
                <p className="font-mono text-[10px] text-zinc-500">
                  {beCost.missedR != null ? `${formatSignedR(beCost.missedR)} est.` : "Needs SL/TP/Risk"}
                </p>
              </div>
            </div>

            {beCost.trades.length === 0 ? (
              <p className="rounded-lg border border-zinc-800/70 bg-zinc-950/50 p-3 text-xs text-emerald-300">
                All {beCost.totalBeHitCount} breakeven stops protected you — none reached TP afterwards.
              </p>
            ) : (
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {beCost.trades.map((item) => (
                  <Link
                    key={item.id}
                    href={`/trades/${item.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs transition hover:border-zinc-700"
                  >
                    <div>
                      <p className="font-mono font-semibold text-zinc-200">
                        {item.symbol} ({item.direction.toUpperCase()})
                        <span className="ml-2 font-sans font-normal text-zinc-500">
                          {item.dateKey} · {item.entryType}
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                        Actual: {formatSignedUsd(item.actualPnlUsd)} · Est. Full TP:{" "}
                        {item.estimatedFullTpUsd != null
                          ? formatSignedUsd(item.estimatedFullTpUsd)
                          : "-"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="font-semibold text-amber-300">
                        {item.missedUsd != null
                          ? `${formatSignedUsd(item.missedUsd)} left`
                          : "TP hit"}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </CollapsibleSection>
    </div>
  );
}
