"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  DashboardBreakdowns,
  EntryTypePnlBarItem,
  PieSliceItem,
} from "@/lib/trading/calculations";

type BreakdownChartsProps = {
  breakdowns: DashboardBreakdowns;
};

type PieTooltipPayload = {
  payload?: PieSliceItem;
};

type BarTooltipPayload = {
  payload?: EntryTypePnlBarItem;
};

function CountPieTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: PieTooltipPayload[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const slice = payload[0]?.payload;
  if (!slice) return null;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: slice.color }}
        />
        <span className="font-semibold text-zinc-100">{slice.name}</span>
      </div>
      <p className="mt-1 font-mono text-zinc-300">
        {slice.count} trade{slice.count === 1 ? "" : "s"} ({slice.percent.toFixed(1)}%)
      </p>
    </div>
  );
}

function EntryPnlTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: BarTooltipPayload[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-zinc-100">{row.entryType}</p>
      <p
        className={`mt-1 font-mono font-semibold ${
          row.netPnlUsd > 0
            ? "text-emerald-400"
            : row.netPnlUsd < 0
            ? "text-rose-400"
            : "text-zinc-300"
        }`}
      >
        {row.netPnlUsd > 0 ? "+" : row.netPnlUsd < 0 ? "-" : ""}$
        {Math.abs(row.netPnlUsd).toFixed(2)}
      </p>
      <p className="text-zinc-400">
        {row.count} trade{row.count === 1 ? "" : "s"}
      </p>
    </div>
  );
}

function DonutCard({
  title,
  slices,
}: {
  title: string;
  slices: PieSliceItem[];
}) {
  return (
    <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
      <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>

      {slices.length === 0 ? (
        <p className="py-10 text-center text-xs text-zinc-500">No closed trades</p>
      ) : (
        <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row">
          <div className="h-40 w-40 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={38}
                  outerRadius={62}
                  paddingAngle={2}
                  stroke="none"
                >
                  {slices.map((slice) => (
                    <Cell key={slice.name} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip content={<CountPieTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="w-full space-y-1.5 text-xs">
            {slices.map((slice) => (
              <li
                key={slice.name}
                className="flex items-center justify-between gap-2 text-zinc-300"
              >
                <span className="flex items-center gap-2 truncate">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="truncate">{slice.name}</span>
                </span>
                <span className="shrink-0 font-mono text-zinc-400">
                  {slice.count} ({slice.percent.toFixed(1)}%)
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function BreakdownCharts({ breakdowns }: BreakdownChartsProps) {
  return (
    <section className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <DonutCard title="Win / Loss / Breakeven" slices={breakdowns.outcomePie} />
        <DonutCard title="Trades by Entry Type" slices={breakdowns.entryTypePie} />
        <DonutCard title="Trades by Direction" slices={breakdowns.directionPie} />
        <DonutCard title="Trades by Session" slices={breakdowns.sessionPie} />
      </div>

      <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-zinc-100">
            Net P&amp;L by Entry Type ($)
          </h3>
          <p className="text-xs text-zinc-500">
            Bar chart used because setup P&amp;L can be positive or negative
          </p>
        </div>

        {breakdowns.pnlByEntryType.length === 0 ? (
          <p className="py-10 text-center text-xs text-zinc-500">No closed trades</p>
        ) : (
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={breakdowns.pnlByEntryType}
                margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
              >
                <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="entryType"
                  tick={{ fill: "#a1a1aa", fontSize: 11 }}
                  axisLine={{ stroke: "#3f3f46" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#71717a", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                  tickFormatter={(v: number) =>
                    `${v < 0 ? "-" : ""}$${Math.abs(v).toFixed(0)}`
                  }
                />
                <Tooltip content={<EntryPnlTooltip />} />
                <ReferenceLine y={0} stroke="#52525b" />
                <Bar dataKey="netPnlUsd" radius={[6, 6, 0, 0]}>
                  {breakdowns.pnlByEntryType.map((entry) => (
                    <Cell
                      key={entry.entryType}
                      fill={entry.netPnlUsd >= 0 ? "#10b981" : "#f43f5e"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
