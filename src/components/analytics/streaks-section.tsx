"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Flame } from "lucide-react";
import type { StreakAnalysis, StreakBucket } from "@/lib/trading/calculations";
import { CollapsibleSection } from "@/components/ui/collapsible-section";

type StreakTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload?: StreakBucket }>;
  kind: "Win" | "Loss";
};

function StreakTooltip({ active, payload, kind }: StreakTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const bucket = payload[0]?.payload;
  if (!bucket) return null;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-zinc-100">
        {bucket.length}-{kind} Streak
      </p>
      <p className="mt-1 font-mono text-zinc-300">
        Occurred {bucket.frequency} time{bucket.frequency === 1 ? "" : "s"}
      </p>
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

export function StreaksSection({ streaks }: { streaks: StreakAnalysis }) {
  return (
    <CollapsibleSection
      title="Win & Losing Streaks"
      subtitle="Consecutive closed trade runs ordered by close time (breakevens reset streaks)"
      icon={<Flame className="h-4 w-4 text-amber-400" />}
      storageKey="tradelog:analytics:streaks"
      defaultOpen
      summary={
        <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
          Max {streaks.maxWinStreak}W / {streaks.maxLossStreak}L
        </span>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
            Current Streak
          </p>
          <p
            className={`mt-1 font-mono text-lg font-bold ${
              streaks.currentStreakType === "win"
                ? "text-emerald-400"
                : streaks.currentStreakType === "loss"
                ? "text-rose-400"
                : "text-zinc-300"
            }`}
          >
            {streaks.currentStreakType === "none"
              ? "0 (Neutral)"
              : `${streaks.currentStreakCount} ${
                  streaks.currentStreakType === "win" ? "Wins" : "Losses"
                }`}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
            Longest Win Streak
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-emerald-400">
            {streaks.maxWinStreak}W
          </p>
          <p className="font-mono text-[11px] text-zinc-400">
            Avg:{" "}
            {streaks.avgWinStreakLength != null
              ? `${streaks.avgWinStreakLength.toFixed(1)}W`
              : "-"}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
            Longest Loss Streak
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-rose-400">
            {streaks.maxLossStreak}L
          </p>
          <p className="font-mono text-[11px] text-zinc-400">
            Avg:{" "}
            {streaks.avgLossStreakLength != null
              ? `${streaks.avgLossStreakLength.toFixed(1)}L`
              : "-"}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
            Best Win Run ($)
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-emerald-400">
            {formatSignedUsd(streaks.bestWinStreakPnlUsd)}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
            Worst Loss Run ($)
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-rose-400">
            {formatSignedUsd(streaks.worstLossStreakPnlUsd)}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3">
          <p className="mb-2 text-xs font-medium text-emerald-300">
            Win Streak Length Distribution
          </p>
          {streaks.winStreakDistribution.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">No win streaks</p>
          ) : (
            <div className="h-40 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={streaks.winStreakDistribution}>
                  <CartesianGrid
                    stroke="#27272a"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="length"
                    tick={{ fill: "#a1a1aa", fontSize: 11 }}
                    tickFormatter={(v: number) => `${v}W`}
                    axisLine={{ stroke: "#3f3f46" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={32}
                  />
                  <Tooltip content={<StreakTooltip kind="Win" />} />
                  <Bar dataKey="frequency" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3">
          <p className="mb-2 text-xs font-medium text-rose-300">
            Loss Streak Length Distribution
          </p>
          {streaks.lossStreakDistribution.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">No loss streaks</p>
          ) : (
            <div className="h-40 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={streaks.lossStreakDistribution}>
                  <CartesianGrid
                    stroke="#27272a"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="length"
                    tick={{ fill: "#a1a1aa", fontSize: 11 }}
                    tickFormatter={(v: number) => `${v}L`}
                    axisLine={{ stroke: "#3f3f46" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={32}
                  />
                  <Tooltip content={<StreakTooltip kind="Loss" />} />
                  <Bar dataKey="frequency" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </CollapsibleSection>
  );
}
