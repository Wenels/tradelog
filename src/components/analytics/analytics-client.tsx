"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  ChevronsDownUp,
  ChevronsUpDown,
  Loader2,
  Plus,
  RefreshCw,
  Tag,
  Wallet,
} from "lucide-react";
import type { AccountRow } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  ANALYTICS_TRADE_SELECT_COLS,
  analyzeBreakevenCost,
  analyzePlannedVsAchievedRR,
  analyzeStreaks,
  buildEdgeAnalytics,
  filterDashboardTrades,
  getDateRangeDateKeys,
  getUtcPaddedDateBounds,
  type AnalyticsTradeInput,
  type ClosedAnalyticsTrade,
  type DateRangePreset,
} from "@/lib/trading/calculations";
import { GroupPerformanceTable } from "./group-performance-section";
import { RRAndBeSection } from "./rr-and-be-section";
import { TimeHeatmapSection } from "./time-heatmap-section";
import { StreaksSection } from "./streaks-section";
import { DateRangePills } from "@/components/ui/date-range-pills";
import { setPersistedBooleans } from "@/lib/ui/use-persisted-state";

const ANALYTICS_SECTION_KEYS = [
  "tradelog:analytics:entry-type",
  "tradelog:analytics:session",
  "tradelog:analytics:direction",
  "tradelog:analytics:htf-bias",
  "tradelog:analytics:bias-flip",
  "tradelog:analytics:followed-plan",
  "tradelog:analytics:zone-correct",
  "tradelog:analytics:checklist",
  "tradelog:analytics:rr",
  "tradelog:analytics:be-cost",
  "tradelog:analytics:heatmap",
  "tradelog:analytics:streaks",
] as const;

type AnalyticsClientProps = {
  activeAccount: AccountRow | null;
  timezone: string;
  breakevenThresholdUsd: number;
  initialTrades: AnalyticsTradeInput[];
  initialHasSampleTrades: boolean;
  initialSymbols: string[];
  initialError?: string | null;
};

export function AnalyticsClient({
  activeAccount,
  timezone,
  breakevenThresholdUsd,
  initialTrades,
  initialHasSampleTrades,
  initialSymbols,
  initialError = null,
}: AnalyticsClientProps) {
  const [preset, setPreset] = useState<DateRangePreset>("all_time");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [symbolFilter, setSymbolFilter] = useState("ALL");
  const [includeSample, setIncludeSample] = useState(false);

  const [rawTrades, setRawTrades] = useState<AnalyticsTradeInput[]>(initialTrades);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const isFirstMount = useRef(true);

  const dateBounds = useMemo(
    () =>
      getDateRangeDateKeys({
        preset,
        timezone,
        customStart,
        customEnd,
      }),
    [preset, timezone, customStart, customEnd]
  );

  const fetchFilteredTrades = useCallback(async () => {
    if (!activeAccount) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const supabase = createClient();
      const { gteIso, lteIso } = getUtcPaddedDateBounds(
        dateBounds.startKey,
        dateBounds.endKey
      );

      let query = supabase
        .from("trades")
        .select(ANALYTICS_TRADE_SELECT_COLS)
        .eq("account_id", activeAccount.id)
        .not("pnl_usd", "is", null)
        .order("close_time", { ascending: true });

      if (!includeSample) {
        query = query.eq("is_sample", false);
      }
      if (symbolFilter !== "ALL") {
        query = query.eq("symbol", symbolFilter);
      }
      if (gteIso) {
        query = query.or(
          `close_time.gte.${gteIso},and(close_time.is.null,open_time.gte.${gteIso})`
        );
      }
      if (lteIso) {
        query = query.or(
          `close_time.lte.${lteIso},and(close_time.is.null,open_time.lte.${lteIso})`
        );
      }

      const { data, error } = await query;
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      setRawTrades((data ?? []) as AnalyticsTradeInput[]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load analytics data."
      );
    } finally {
      setLoading(false);
    }
  }, [
    activeAccount,
    includeSample,
    symbolFilter,
    dateBounds.startKey,
    dateBounds.endKey,
  ]);

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    void fetchFilteredTrades();
  }, [fetchFilteredTrades]);

  const closedTrades = useMemo(
    () =>
      filterDashboardTrades(rawTrades, {
        includeSample,
        symbol: symbolFilter,
        timezone,
        startKey: dateBounds.startKey,
        endKey: dateBounds.endKey,
      }).inRange as ClosedAnalyticsTrade[],
    [
      rawTrades,
      includeSample,
      symbolFilter,
      timezone,
      dateBounds.startKey,
      dateBounds.endKey,
    ]
  );

  const edge = useMemo(
    () => buildEdgeAnalytics(closedTrades, breakevenThresholdUsd),
    [closedTrades, breakevenThresholdUsd]
  );

  const rrSummary = useMemo(
    () => analyzePlannedVsAchievedRR(closedTrades, timezone),
    [closedTrades, timezone]
  );

  const beCost = useMemo(
    () => analyzeBreakevenCost(closedTrades, timezone),
    [closedTrades, timezone]
  );

  const streaks = useMemo(
    () => analyzeStreaks(closedTrades, breakevenThresholdUsd),
    [closedTrades, breakevenThresholdUsd]
  );

  if (!activeAccount) {
    return (
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-8 text-center">
        <Wallet className="mx-auto h-10 w-10 text-emerald-400" />
        <h1 className="mt-4 text-xl font-semibold text-zinc-100">
          Create your first trading account
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
          Add an Exness Demo or Live account first so system edge analytics stay
          isolated per account.
        </p>
        <Link
          href="/accounts"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          Go to Accounts
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
              System Edge Analytics
            </h1>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                activeAccount.type === "live"
                  ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                  : "bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30"
              }`}
            >
              {activeAccount.type} · {activeAccount.name}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            4H bias + 15M zone edge diagnostics · Closed trades only · Grouped in{" "}
            {timezone}
          </p>
        </div>

        <Link
          href="/trades/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" />
          Log Trade
        </Link>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
        <DateRangePills
          idPrefix="analytics"
          preset={preset}
          onPresetChange={setPreset}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={setCustomStart}
          onCustomEndChange={setCustomEnd}
          timezone={timezone}
        />

        <div>
          <label
            htmlFor="analytics-symbol"
            className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500"
          >
            Symbol
          </label>
          <select
            id="analytics-symbol"
            value={symbolFilter}
            onChange={(e) => setSymbolFilter(e.target.value)}
            className="mt-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="ALL">All Symbols</option>
            {initialSymbols.map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>
        </div>

        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 select-none">
          <input
            type="checkbox"
            checked={includeSample}
            onChange={(e) => setIncludeSample(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
          />
          Include sample data
        </label>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const updates: Record<string, boolean> = {};
              for (const k of ANALYTICS_SECTION_KEYS) updates[k] = true;
              setPersistedBooleans(updates);
            }}
            title="Expand all analytics sections"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Expand</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const updates: Record<string, boolean> = {};
              for (const k of ANALYTICS_SECTION_KEYS) updates[k] = false;
              setPersistedBooleans(updates);
            }}
            title="Collapse all analytics sections"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Collapse</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchFilteredTrades()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {loading ? "Updating…" : "Refresh"}
          </button>
        </div>
      </div>

      {/* Error banner */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          Could not load analytics: {errorMessage}
        </div>
      )}

      {/* Small sample warning */}
      {closedTrades.length > 0 && closedTrades.length < 30 && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Small sample ({closedTrades.length} closed trade
            {closedTrades.length === 1 ? "" : "s"}): edge comparisons are not
            statistically reliable until at least 30 closed trades.
          </span>
        </div>
      )}

      {/* Untagged CSV reminder */}
      {edge.untaggedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <span className="flex items-center gap-2">
            <Tag className="h-4 w-4 shrink-0 text-amber-400" />
            {edge.untaggedCount} closed trade{edge.untaggedCount === 1 ? "" : "s"}{" "}
            are missing Setup, Session, or 4H Bias and are grouped under
            &ldquo;Untagged&rdquo;.
          </span>
          <Link
            href="/trades"
            className="font-semibold text-amber-300 underline hover:text-amber-200"
          >
            Complete Untagged Trades →
          </Link>
        </div>
      )}

      {/* Empty state vs Analytics */}
      {closedTrades.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center">
          <BarChart3 className="mx-auto h-10 w-10 text-zinc-600" />
          <h2 className="mt-3 text-lg font-semibold text-zinc-100">
            {initialHasSampleTrades && !includeSample
              ? "No real closed trades in this filter"
              : "No closed trades to analyze yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            {initialHasSampleTrades && !includeSample
              ? "Toggle \"Include sample data\" above to explore setup, bias, R:R, and heatmap analytics, or log your first real trade."
              : "Log closed trades (or load the 15 sample trades on the Dashboard) to unlock setup edge and execution analytics."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              href="/trades/new"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" />
              Log Trade
            </Link>
            {initialHasSampleTrades && !includeSample && (
              <button
                type="button"
                onClick={() => setIncludeSample(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-500"
              >
                Turn On Sample Data
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Entry Type (which setup pays) */}
          <GroupPerformanceTable
            title="Performance by Entry Type (Setup Edge)"
            subtitle="Shows which 15M entry model generates positive Average R and Profit Factor"
            rows={edge.byEntryType}
            showAvgRChart
            storageKey="tradelog:analytics:entry-type"
          />

          {/* 2. Session, Direction, 4H Bias */}
          <div className="grid gap-4 lg:grid-cols-2">
            <GroupPerformanceTable
              title="Performance by Session"
              subtitle="Asia, London, New York, and Untagged"
              rows={edge.bySession}
              showAvgRChart
              storageKey="tradelog:analytics:session"
            />
            <div className="space-y-4">
              <GroupPerformanceTable
                title="Performance by Direction"
                subtitle="Buy vs Sell execution"
                rows={edge.byDirection}
                storageKey="tradelog:analytics:direction"
              />
              <GroupPerformanceTable
                title="Performance by 4H Bias"
                subtitle="Bullish vs Bearish vs Untagged"
                rows={edge.byHtfBias}
                storageKey="tradelog:analytics:htf-bias"
              />
            </div>
          </div>

          {/* 3. Bias Flip vs Mid-Trend & Followed Plan vs Not */}
          <div className="grid gap-4 lg:grid-cols-2">
            <GroupPerformanceTable
              title="Recent 4H Bias Flip (<= 3 Days) vs Established Trend"
              subtitle="Check if trading right after a 4H bias shift performs worse than mid-trend"
              rows={edge.byBiasFlip}
              showAvgRChart
              storageKey="tradelog:analytics:bias-flip"
            />
            <GroupPerformanceTable
              title="Followed Plan vs Broke Plan"
              subtitle="Your single biggest honesty metric — edge with discipline vs without"
              rows={edge.byFollowedPlan}
              showAvgRChart
              storageKey="tradelog:analytics:followed-plan"
            />
          </div>

          {/* Zone & Checklist checks */}
          <div className="grid gap-4 lg:grid-cols-2">
            <GroupPerformanceTable
              title="Premium / Discount Zone Alignment"
              subtitle="FVG/zone in discount for buys or premium for sells"
              rows={edge.byZoneCorrect}
              storageKey="tradelog:analytics:zone-correct"
            />
            <GroupPerformanceTable
              title="Pre-Trade Checklist Adherence"
              subtitle="Checklist Passed vs Skipped Checklist"
              rows={edge.byChecklistPassed}
              storageKey="tradelog:analytics:checklist"
            />
          </div>

          {/* 4. Planned R:R vs Achieved R & 5. BE Hit -> Reached TP Cost Tracker */}
          <RRAndBeSection rrSummary={rrSummary} beCost={beCost} />

          {/* 6. Day of Week & Hour of Day Heatmap */}
          <TimeHeatmapSection
            closedTrades={closedTrades}
            timezone={timezone}
            breakevenThresholdUsd={breakevenThresholdUsd}
          />

          {/* 7. Win & Losing Streaks */}
          <StreaksSection streaks={streaks} />
        </div>
      )}
    </div>
  );
}
