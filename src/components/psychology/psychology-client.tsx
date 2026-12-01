"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Brain,
  Loader2,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react";
import type {
  AccountRow,
  RuleToRememberRow,
  WeaknessRow,
} from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  analyzeAfterConsecutiveLosses,
  analyzeEmotionsBefore,
  analyzeMentalState,
  analyzeMistakeCosts,
  filterDashboardTrades,
  getDateRangeDateKeys,
  getUtcPaddedDateBounds,
  PSYCHOLOGY_TRADE_SELECT_COLS,
  sortClosedTradesAscending,
  type ClosedPsychologyTrade,
  type DateRangePreset,
  type PsychologyTradeInput,
} from "@/lib/trading/calculations";
import { PsychologyAnalyticsSection } from "./psychology-analytics-section";
import { WeaknessesManager } from "./weaknesses-manager";
import { RulesManager } from "./rules-manager";

type PsychologyTab = "analytics" | "weaknesses" | "rules";

type PsychologyClientProps = {
  userId: string;
  activeAccount: AccountRow | null;
  timezone: string;
  breakevenThresholdUsd: number;
  availableMistakeTags: string[];
  initialTrades: PsychologyTradeInput[];
  initialHasSampleTrades: boolean;
  initialSymbols: string[];
  initialWeaknesses: WeaknessRow[];
  initialRules: RuleToRememberRow[];
  initialError?: string | null;
};

export function PsychologyClient({
  userId,
  activeAccount,
  timezone,
  breakevenThresholdUsd,
  availableMistakeTags,
  initialTrades,
  initialHasSampleTrades,
  initialSymbols,
  initialWeaknesses,
  initialRules,
  initialError = null,
}: PsychologyClientProps) {
  const [activeTab, setActiveTab] = useState<PsychologyTab>("analytics");
  const [preset, setPreset] = useState<DateRangePreset>("all_time");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [symbolFilter, setSymbolFilter] = useState("ALL");
  const [includeSample, setIncludeSample] = useState(false);

  const [rawTrades, setRawTrades] = useState<PsychologyTradeInput[]>(initialTrades);
  const [allSampledTrades, setAllSampledTrades] =
    useState<PsychologyTradeInput[]>(initialTrades);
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

      let rangeQuery = supabase
        .from("trades")
        .select(PSYCHOLOGY_TRADE_SELECT_COLS)
        .eq("account_id", activeAccount.id)
        .not("close_time", "is", null)
        .not("pnl_usd", "is", null)
        .order("close_time", { ascending: true });

      if (!includeSample) {
        rangeQuery = rangeQuery.eq("is_sample", false);
      }
      if (symbolFilter !== "ALL") {
        rangeQuery = rangeQuery.eq("symbol", symbolFilter);
      }
      if (gteIso) {
        rangeQuery = rangeQuery.gte("close_time", gteIso);
      }
      if (lteIso) {
        rangeQuery = rangeQuery.lte("close_time", lteIso);
      }

      // Full account closed sequence for consecutive-loss and 8-week weakness tracking
      let seqQuery = supabase
        .from("trades")
        .select(PSYCHOLOGY_TRADE_SELECT_COLS)
        .eq("account_id", activeAccount.id)
        .not("close_time", "is", null)
        .not("pnl_usd", "is", null)
        .order("close_time", { ascending: true });
      if (!includeSample) {
        seqQuery = seqQuery.eq("is_sample", false);
      }

      const [rangeRes, seqRes] = await Promise.all([rangeQuery, seqQuery]);
      if (rangeRes.error) {
        setErrorMessage(rangeRes.error.message);
        return;
      }
      if (seqRes.error) {
        setErrorMessage(seqRes.error.message);
        return;
      }

      setRawTrades((rangeRes.data ?? []) as PsychologyTradeInput[]);
      setAllSampledTrades((seqRes.data ?? []) as PsychologyTradeInput[]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load psychology data."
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
      }).inRange as ClosedPsychologyTrade[],
    [
      rawTrades,
      includeSample,
      symbolFilter,
      timezone,
      dateBounds.startKey,
      dateBounds.endKey,
    ]
  );

  const accountClosedSequence = useMemo(
    () =>
      sortClosedTradesAscending(
        allSampledTrades.filter(
          (t): t is ClosedPsychologyTrade =>
            t.close_time != null &&
            t.pnl_usd != null &&
            (includeSample || !t.is_sample)
        )
      ),
    [allSampledTrades, includeSample]
  );

  const inRangeIds = useMemo(
    () => new Set(closedTrades.map((t) => t.id)),
    [closedTrades]
  );

  const emotionsBefore = useMemo(
    () => analyzeEmotionsBefore(closedTrades, breakevenThresholdUsd),
    [closedTrades, breakevenThresholdUsd]
  );

  const mistakeCosts = useMemo(
    () => analyzeMistakeCosts(closedTrades, breakevenThresholdUsd),
    [closedTrades, breakevenThresholdUsd]
  );

  const afterLosses = useMemo(
    () =>
      analyzeAfterConsecutiveLosses(accountClosedSequence, {
        inRangeIds,
        breakevenThresholdUsd,
      }),
    [accountClosedSequence, inRangeIds, breakevenThresholdUsd]
  );

  const mentalState = useMemo(
    () =>
      analyzeMentalState(closedTrades, {
        timezone,
        breakevenThresholdUsd,
      }),
    [closedTrades, timezone, breakevenThresholdUsd]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
              Psychology, Weaknesses &amp; Rules
            </h1>
            {activeAccount && (
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  activeAccount.type === "live"
                    ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                    : "bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30"
                }`}
              >
                {activeAccount.type} · {activeAccount.name}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Spot emotional leaks, tilt after losses, recurring weaknesses, and manage pre-trade rules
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

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        {(
          [
            { id: "analytics", label: "Psychology Analytics" },
            { id: "weaknesses", label: "Weaknesses" },
            { id: "rules", label: "Rules to Remember" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === tab.id
                ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                : "bg-zinc-900/60 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      {/* Account-scoped filter bar (used by Analytics & Weakness occurrence counts) */}
      {activeAccount && activeTab !== "rules" && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          {activeTab === "analytics" && (
            <>
              <div>
                <label
                  htmlFor="psych-date-range"
                  className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500"
                >
                  Date Range
                </label>
                <select
                  id="psych-date-range"
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as DateRangePreset)}
                  className="mt-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
                >
                  <option value="this_week">This Week</option>
                  <option value="this_month">This Month</option>
                  <option value="last_30_days">Last 30 Days</option>
                  <option value="all_time">All Time</option>
                  <option value="custom">Custom</option>
                </select>
              </div>

              {preset === "custom" && (
                <>
                  <div>
                    <label
                      htmlFor="psych-start-date"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500"
                    >
                      From ({timezone})
                    </label>
                    <input
                      id="psych-start-date"
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="mt-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="psych-end-date"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500"
                    >
                      To ({timezone})
                    </label>
                    <input
                      id="psych-end-date"
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="mt-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="psych-symbol"
                  className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500"
                >
                  Symbol
                </label>
                <select
                  id="psych-symbol"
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
            </>
          )}

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 select-none">
            <input
              type="checkbox"
              checked={includeSample}
              onChange={(e) => setIncludeSample(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
            />
            Include sample data
          </label>

          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchFilteredTrades()}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {loading ? "Updating…" : "Refresh"}
          </button>
        </div>
      )}

      {/* Tab Content */}
      {activeTab === "analytics" && (
        !activeAccount ? (
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-8 text-center">
            <Wallet className="mx-auto h-10 w-10 text-emerald-400" />
            <h2 className="mt-3 text-lg font-semibold text-zinc-100">
              Create your first trading account
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-zinc-400">
              Add a Demo or Live account first to inspect psychology analytics.
            </p>
            <Link
              href="/accounts"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950"
            >
              Go to Accounts
            </Link>
          </div>
        ) : closedTrades.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center">
            <Brain className="mx-auto h-10 w-10 text-zinc-600" />
            <h2 className="mt-3 text-lg font-semibold text-zinc-100">
              {initialHasSampleTrades && !includeSample
                ? "No real closed trades in this filter"
                : "No closed trades to analyze yet"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              {initialHasSampleTrades && !includeSample
                ? "Toggle \"Include sample data\" above to preview emotional patterns and tilt analytics, or log a trade with emotion and mistake tags."
                : "Log closed trades with mental state, emotions, and mistake tags to uncover psychological leaks."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/trades/new"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950"
              >
                <Plus className="h-4 w-4" />
                Log Trade
              </Link>
              {initialHasSampleTrades && !includeSample && (
                <button
                  type="button"
                  onClick={() => setIncludeSample(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 hover:border-zinc-500"
                >
                  Turn On Sample Data
                </button>
              )}
            </div>
          </div>
        ) : (
          <PsychologyAnalyticsSection
            emotionsBefore={emotionsBefore}
            mistakeCosts={mistakeCosts}
            afterLosses={afterLosses}
            mentalState={mentalState}
          />
        )
      )}

      {activeTab === "weaknesses" && (
        <WeaknessesManager
          userId={userId}
          initialWeaknesses={initialWeaknesses}
          closedTrades={accountClosedSequence}
          availableMistakeTags={availableMistakeTags}
          timezone={timezone}
        />
      )}

      {activeTab === "rules" && (
        <RulesManager userId={userId} initialRules={initialRules} />
      )}
    </div>
  );
}
