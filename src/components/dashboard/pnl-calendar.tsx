"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import {
  buildDailyPnlMap,
  buildMonthCalendarGrid,
  getTodayDateKeyInTimezone,
  type ClosedDashboardTrade,
  type DailyPnlSummary,
} from "@/lib/trading/calculations";

type PnlCalendarProps = {
  closedTrades: ClosedDashboardTrade[];
  timezone: string;
  breakevenThresholdUsd: number;
};

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function formatSignedCurrency(val: number, compact = false): string {
  const abs = Math.abs(val);
  const formatted = compact && abs >= 1000
    ? `${(abs / 1000).toFixed(1)}k`
    : abs.toFixed(compact ? 0 : 2);
  if (val > 0) return `+$${formatted}`;
  if (val < 0) return `-$${formatted}`;
  return `$${formatted}`;
}

function getDayCellClasses(
  summary: DailyPnlSummary<ClosedDashboardTrade> | null,
  inCurrentMonth: boolean,
  maxAbs: number
): string {
  if (!inCurrentMonth) {
    return "border-zinc-900 bg-zinc-950/30 text-zinc-700";
  }
  if (!summary || summary.tradeCount === 0) {
    return "border-zinc-800/80 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700";
  }
  if (summary.netPnlUsd === 0) {
    return "border-zinc-600/80 bg-zinc-800/80 text-zinc-200 hover:border-zinc-400";
  }

  const ratio = maxAbs > 0 ? Math.abs(summary.netPnlUsd) / maxAbs : 1;
  if (summary.netPnlUsd > 0) {
    if (ratio >= 0.65) {
      return "border-emerald-500/60 bg-emerald-500/25 text-emerald-200 hover:border-emerald-400";
    }
    if (ratio >= 0.3) {
      return "border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:border-emerald-400";
    }
    return "border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400";
  }

  if (ratio >= 0.65) {
    return "border-rose-500/60 bg-rose-500/25 text-rose-200 hover:border-rose-400";
  }
  if (ratio >= 0.3) {
    return "border-rose-500/40 bg-rose-500/15 text-rose-200 hover:border-rose-400";
  }
  return "border-rose-500/25 bg-rose-500/10 text-rose-300 hover:border-rose-400";
}

function formatCloseClock(iso: string, timezone: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(dt);
}

export function PnlCalendar({
  closedTrades,
  timezone,
  breakevenThresholdUsd,
}: PnlCalendarProps) {
  const todayKey = useMemo(
    () => getTodayDateKeyInTimezone(timezone),
    [timezone]
  );

  const initialYearMonth = useMemo(() => {
    const parts = todayKey.split("-");
    const year = Number(parts[0]) || new Date().getUTCFullYear();
    const month = Number(parts[1]) || new Date().getUTCMonth() + 1;
    return { year, month };
  }, [todayKey]);

  const [viewYear, setViewYear] = useState(initialYearMonth.year);
  const [viewMonth, setViewMonth] = useState(initialYearMonth.month);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const dailyMap = useMemo(
    () =>
      buildDailyPnlMap(closedTrades, {
        timezone,
        breakevenThresholdUsd,
      }),
    [closedTrades, timezone, breakevenThresholdUsd]
  );

  const calendar = useMemo(
    () =>
      buildMonthCalendarGrid({
        year: viewYear,
        month: viewMonth,
        dailyMap,
        todayKey,
      }),
    [viewYear, viewMonth, dailyMap, todayKey]
  );

  const monthLabel = useMemo(() => {
    const d = new Date(Date.UTC(viewYear, viewMonth - 1, 1));
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      month: "long",
      year: "numeric",
    }).format(d);
  }, [viewYear, viewMonth]);

  function goPrevMonth() {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function goToday() {
    setViewYear(initialYearMonth.year);
    setViewMonth(initialYearMonth.month);
  }

  const selectedDay = selectedDateKey ? dailyMap.get(selectedDateKey) ?? null : null;
  const { summary } = calendar;

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4 sm:p-5">
      {/* Header & month navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-emerald-400" />
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Daily P&amp;L Calendar
            </h2>
            <p className="text-xs text-zinc-500">
              Grouped by close date ({timezone})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Previous month"
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[130px] text-center text-sm font-semibold text-zinc-100">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Next month"
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="ml-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            Today
          </button>
        </div>
      </div>

      {/* Monthly summary bar */}
      <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3 text-xs sm:grid-cols-5">
        <div>
          <span className="text-zinc-500">Month Net P&amp;L</span>
          <p
            className={`mt-0.5 font-mono font-semibold ${
              summary.netPnlUsd > 0
                ? "text-emerald-400"
                : summary.netPnlUsd < 0
                ? "text-rose-400"
                : "text-zinc-300"
            }`}
          >
            {formatSignedCurrency(summary.netPnlUsd)}
          </p>
        </div>
        <div>
          <span className="text-zinc-500">Green Days</span>
          <p className="mt-0.5 font-mono font-semibold text-emerald-400">
            {summary.greenDays}
          </p>
        </div>
        <div>
          <span className="text-zinc-500">Red Days</span>
          <p className="mt-0.5 font-mono font-semibold text-rose-400">
            {summary.redDays}
          </p>
        </div>
        <div>
          <span className="text-zinc-500">Best Day</span>
          <p className="mt-0.5 font-mono font-semibold text-emerald-400">
            {summary.bestDay
              ? `${formatSignedCurrency(summary.bestDay.netPnlUsd)} (${summary.bestDay.dateKey.slice(5)})`
              : "-"}
          </p>
        </div>
        <div>
          <span className="text-zinc-500">Worst Day</span>
          <p className="mt-0.5 font-mono font-semibold text-rose-400">
            {summary.worstDay
              ? `${formatSignedCurrency(summary.worstDay.netPnlUsd)} (${summary.worstDay.dateKey.slice(5)})`
              : "-"}
          </p>
        </div>
      </div>

      {/* Calendar header row */}
      <div className="mt-4 grid grid-cols-7 gap-1 sm:gap-1.5 md:grid-cols-8">
        {WEEKDAY_HEADERS.map((dayName) => (
          <div
            key={dayName}
            className="py-1 text-center text-[11px] font-medium uppercase tracking-wider text-zinc-500"
          >
            {dayName}
          </div>
        ))}
        <div className="hidden py-1 text-center text-[11px] font-medium uppercase tracking-wider text-zinc-500 md:block">
          Week
        </div>
      </div>

      {/* Calendar week rows */}
      <div className="mt-1 space-y-1.5">
        {calendar.weeks.map((week) => (
          <div key={week.weekIndex} className="space-y-1">
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 md:grid-cols-8">
              {week.days.map((cell) => {
                const cellClasses = getDayCellClasses(
                  cell.summary,
                  cell.inCurrentMonth,
                  summary.maxAbsDailyPnlUsd
                );
                const hasTrades = Boolean(cell.summary && cell.summary.tradeCount > 0);
                const pnlVal = cell.summary?.netPnlUsd ?? 0;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    disabled={!hasTrades}
                    onClick={() => hasTrades && setSelectedDateKey(cell.dateKey)}
                    className={`flex min-h-[58px] flex-col justify-between rounded-lg border p-1.5 text-left transition sm:min-h-[76px] sm:p-2 ${cellClasses} ${
                      cell.isToday ? "ring-1 ring-sky-400/70" : ""
                    } ${hasTrades ? "cursor-pointer" : "cursor-default"}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[11px] font-semibold ${
                          cell.isToday ? "text-sky-300" : ""
                        }`}
                      >
                        {cell.dayOfMonth}
                      </span>
                      {hasTrades && (
                        <span className="text-[10px] opacity-80">
                          {cell.summary?.tradeCount}t
                        </span>
                      )}
                    </div>

                    {hasTrades ? (
                      <div className="mt-1">
                        <span className="block font-mono text-[10px] font-bold leading-tight sm:hidden">
                          {formatSignedCurrency(pnlVal, true)}
                        </span>
                        <span className="hidden font-mono text-xs font-bold leading-tight sm:block">
                          {formatSignedCurrency(pnlVal)}
                        </span>
                        <span className="hidden text-[10px] opacity-75 sm:block">
                          {cell.summary?.tradeCount}{" "}
                          {cell.summary?.tradeCount === 1 ? "trade" : "trades"}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[10px] text-zinc-700">&nbsp;</span>
                    )}
                  </button>
                );
              })}

              {/* Desktop weekly summary cell */}
              <div className="hidden flex-col justify-between rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2 md:flex">
                <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Wk {week.weekIndex + 1}
                </span>
                <div>
                  <span
                    className={`block font-mono text-xs font-bold ${
                      week.weeklyTradeCount === 0
                        ? "text-zinc-600"
                        : week.weeklyNetPnlUsd > 0
                        ? "text-emerald-400"
                        : week.weeklyNetPnlUsd < 0
                        ? "text-rose-400"
                        : "text-zinc-300"
                    }`}
                  >
                    {week.weeklyTradeCount === 0
                      ? "-"
                      : formatSignedCurrency(week.weeklyNetPnlUsd)}
                  </span>
                  <span className="text-[10px] text-zinc-500">
                    {week.weeklyTradeCount} trade{week.weeklyTradeCount === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile weekly summary pill */}
            {week.weeklyTradeCount > 0 && (
              <div className="flex items-center justify-between rounded-md border border-zinc-800/60 bg-zinc-950/50 px-2.5 py-1 text-[11px] md:hidden">
                <span className="text-zinc-500">
                  Week {week.weekIndex + 1} ({week.weeklyTradeCount}t)
                </span>
                <span
                  className={`font-mono font-semibold ${
                    week.weeklyNetPnlUsd > 0
                      ? "text-emerald-400"
                      : week.weeklyNetPnlUsd < 0
                      ? "text-rose-400"
                      : "text-zinc-300"
                  }`}
                >
                  {formatSignedCurrency(week.weeklyNetPnlUsd)}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Day trades modal */}
      {selectedDateKey && selectedDay && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedDateKey(null);
            }
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-base font-semibold text-zinc-100">
                  Trades on {selectedDateKey}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-zinc-400">
                  {selectedDay.tradeCount} closed trade
                  {selectedDay.tradeCount === 1 ? "" : "s"} · Net:{" "}
                  <span
                    className={
                      selectedDay.netPnlUsd > 0
                        ? "text-emerald-400"
                        : selectedDay.netPnlUsd < 0
                        ? "text-rose-400"
                        : "text-zinc-200"
                    }
                  >
                    {formatSignedCurrency(selectedDay.netPnlUsd)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                aria-label="Close day trades"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {selectedDay.trades.map((trade) => {
                const isBuy = trade.direction === "buy";
                const rVal = trade.r_multiple;
                return (
                  <Link
                    key={trade.id}
                    href={`/trades/${trade.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/60 px-3.5 py-2.5 transition hover:border-zinc-700 hover:bg-zinc-900"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold ${
                          isBuy
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-rose-500/15 text-rose-400"
                        }`}
                      >
                        {isBuy ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {trade.direction.toUpperCase()}
                      </span>
                      <div>
                        <p className="font-mono text-sm font-semibold text-zinc-100">
                          {trade.symbol}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {formatCloseClock(trade.close_time, timezone)} ·{" "}
                          {trade.entry_type ?? "Untagged"} · {trade.session ?? "Untagged"}
                        </p>
                      </div>
                    </div>

                    <div className="text-right font-mono">
                      <p
                        className={`text-sm font-semibold ${
                          trade.pnl_usd > 0
                            ? "text-emerald-400"
                            : trade.pnl_usd < 0
                            ? "text-rose-400"
                            : "text-zinc-300"
                        }`}
                      >
                        {formatSignedCurrency(trade.pnl_usd)}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {rVal != null
                          ? `${rVal > 0 ? "+" : ""}${rVal.toFixed(2)}R`
                          : "No R"}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
