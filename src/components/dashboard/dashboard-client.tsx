"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronsDownUp,
  ChevronsUpDown,
  Database,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
} from "lucide-react";
import type {
  AccountRow,
  RuleToRememberRow,
  WeaknessRow,
} from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  buildDashboardBreakdowns,
  buildEquityCurve,
  calculateAccountBalance,
  DASHBOARD_TRADE_SELECT_COLS,
  evaluateAccountGuardrails,
  filterDashboardTrades,
  formatDateKeyInTimezone,
  getDateRangeDateKeys,
  getUtcPaddedDateBounds,
  resolveEffectiveCloseTime,
  summarizeDashboardStats,
  type ClosedDashboardTrade,
  type DashboardTradeInput,
  type DateRangePreset,
} from "@/lib/trading/calculations";
import { buildSampleTrades } from "@/lib/trading/sample-trades";
import { StatsCards } from "./stats-cards";
import { EquityCurveChart } from "./equity-curve-chart";
import { PnlCalendar } from "./pnl-calendar";
import { BreakdownCharts } from "./breakdown-charts";
import {
  GuardrailBanners,
  PreTradeReminderPanel,
} from "./guardrails-and-reminders";
import { CollapsibleSection } from "@/components/ui/collapsible-section";
import { DateRangePills } from "@/components/ui/date-range-pills";
import { setPersistedBooleans } from "@/lib/ui/use-persisted-state";

const DASHBOARD_SECTION_KEYS = [
  "tradelog:dash:reminders",
  "tradelog:dash:stats",
  "tradelog:dash:equity",
  "tradelog:dash:calendar",
  "tradelog:dash:breakdowns",
] as const;

type DashboardClientProps = {
  userId: string;
  activeAccount: AccountRow | null;
  timezone: string;
  breakevenThresholdUsd: number;
  maxRiskPerTradeUsd: number;
  maxDailyLossUsd: number;
  maxTradesPerDay: number;
  topRules: RuleToRememberRow[];
  topWeakness: WeaknessRow | null;
  initialTrades: DashboardTradeInput[];
  initialOpenTrades: DashboardTradeInput[];
  initialHasSampleTrades: boolean;
  initialSymbols: string[];
  initialAccountNetClosedPnlReal: number;
  initialAccountNetClosedPnlAll: number;
  initialError?: string | null;
};

export function DashboardClient({
  userId,
  activeAccount,
  timezone,
  breakevenThresholdUsd,
  maxRiskPerTradeUsd,
  maxDailyLossUsd,
  maxTradesPerDay,
  topRules,
  topWeakness,
  initialTrades,
  initialOpenTrades,
  initialHasSampleTrades,
  initialSymbols,
  initialAccountNetClosedPnlReal,
  initialAccountNetClosedPnlAll,
  initialError = null,
}: DashboardClientProps) {
  const router = useRouter();

  const [preset, setPreset] = useState<DateRangePreset>("all_time");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [symbolFilter, setSymbolFilter] = useState("ALL");
  const [includeSample, setIncludeSample] = useState(false);

  const [rawTrades, setRawTrades] = useState<DashboardTradeInput[]>(initialTrades);
  const [guardrailTrades, setGuardrailTrades] = useState<DashboardTradeInput[]>(
    () => [...initialTrades, ...initialOpenTrades]
  );
  const [hasSampleTrades, setHasSampleTrades] = useState(initialHasSampleTrades);
  const [availableSymbols, setAvailableSymbols] = useState<string[]>(initialSymbols);
  const [netPnlReal, setNetPnlReal] = useState(initialAccountNetClosedPnlReal);
  const [netPnlAll, setNetPnlAll] = useState(initialAccountNetClosedPnlAll);
  const [priorBalanceDelta, setPriorBalanceDelta] = useState(0);

  const [loading, setLoading] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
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

  const fetchFilteredTrades = useCallback(
    async (opts?: { forceSample?: boolean }) => {
      if (!activeAccount) return;
      const useSample = opts?.forceSample ?? includeSample;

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
          .select(DASHBOARD_TRADE_SELECT_COLS)
          .eq("account_id", activeAccount.id)
          .not("pnl_usd", "is", null)
          .order("close_time", { ascending: true });

        if (!useSample) {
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

        // Also fetch account-wide closed + open trades for balance and guardrails
        const accountAllQuery = supabase
          .from("trades")
          .select(DASHBOARD_TRADE_SELECT_COLS)
          .eq("account_id", activeAccount.id)
          .order("close_time", { ascending: true });

        const [tradesRes, balanceRes] = await Promise.all([query, accountAllQuery]);

        if (tradesRes.error) {
          setErrorMessage(tradesRes.error.message);
          return;
        }
        if (balanceRes.error) {
          setErrorMessage(balanceRes.error.message);
          return;
        }

        const fetched = (tradesRes.data ?? []) as DashboardTradeInput[];
        const accountRows = (balanceRes.data ?? []) as DashboardTradeInput[];

        let sumReal = 0;
        let sumAll = 0;
        let anySample = false;
        let priorSum = 0;

        for (const r of accountRows) {
          if (r.is_sample) {
            anySample = true;
          }
          if (r.pnl_usd != null) {
            const pnl = r.pnl_usd;
            sumAll += pnl;
            if (!r.is_sample) {
              sumReal += pnl;
            }

            if (dateBounds.startKey && (useSample || !r.is_sample)) {
              const effectiveClose = resolveEffectiveCloseTime(r);
              const closeDate = effectiveClose
                ? formatDateKeyInTimezone(effectiveClose, timezone)
                : "";
              if (closeDate && closeDate < dateBounds.startKey) {
                priorSum += pnl;
              }
            }
          }
        }

        setRawTrades(fetched);
        setGuardrailTrades(accountRows);
        setHasSampleTrades(anySample);
        setNetPnlReal(Math.round(sumReal * 100) / 100);
        setNetPnlAll(Math.round(sumAll * 100) / 100);
        setPriorBalanceDelta(Math.round(priorSum * 100) / 100);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load dashboard trades."
        );
      } finally {
        setLoading(false);
      }
    },
    [
      activeAccount,
      includeSample,
      symbolFilter,
      dateBounds.startKey,
      dateBounds.endKey,
      timezone,
    ]
  );

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    void fetchFilteredTrades();
  }, [fetchFilteredTrades]);

  const filtered = useMemo(
    () =>
      filterDashboardTrades(rawTrades, {
        includeSample,
        symbol: symbolFilter,
        timezone,
        startKey: dateBounds.startKey,
        endKey: dateBounds.endKey,
      }),
    [
      rawTrades,
      includeSample,
      symbolFilter,
      timezone,
      dateBounds.startKey,
      dateBounds.endKey,
    ]
  );

  const closedTrades: ClosedDashboardTrade[] = filtered.inRange;
  const startingBalance = Number(activeAccount?.starting_balance ?? 0);
  const currentAccountBalance = calculateAccountBalance(startingBalance, [
    { pnl_usd: includeSample ? netPnlAll : netPnlReal },
  ]);
  const equityStartBalance = startingBalance + priorBalanceDelta;

  const stats = useMemo(
    () =>
      summarizeDashboardStats(closedTrades, {
        startingBalance,
        equityStartBalance,
        currentAccountBalance,
        breakevenThresholdUsd,
      }),
    [
      closedTrades,
      startingBalance,
      equityStartBalance,
      currentAccountBalance,
      breakevenThresholdUsd,
    ]
  );

  const equityCurve = useMemo(
    () =>
      buildEquityCurve(closedTrades, {
        startingBalance: equityStartBalance,
        timezone,
      }),
    [closedTrades, equityStartBalance, timezone]
  );

  const breakdowns = useMemo(
    () => buildDashboardBreakdowns(closedTrades, breakevenThresholdUsd),
    [closedTrades, breakevenThresholdUsd]
  );

  const guardrails = useMemo(
    () =>
      evaluateAccountGuardrails(guardrailTrades, {
        timezone,
        breakevenThresholdUsd,
        maxRiskPerTradeUsd,
        maxDailyLossUsd,
        maxTradesPerDay,
        includeSample,
      }),
    [
      guardrailTrades,
      timezone,
      breakevenThresholdUsd,
      maxRiskPerTradeUsd,
      maxDailyLossUsd,
      maxTradesPerDay,
      includeSample,
    ]
  );

  async function handleSeedSamples() {
    if (!activeAccount) return;
    setSampleBusy(true);
    setErrorMessage(null);
    try {
      const supabase = createClient();
      const rows = buildSampleTrades({
        userId,
        accountId: activeAccount.id,
      });
      const { error } = await supabase.from("trades").insert(rows);
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      const nextSymbols = Array.from(
        new Set([...availableSymbols, "XAUUSD", "EURUSD", "GBPAUD"])
      ).sort();
      setAvailableSymbols(nextSymbols);
      setHasSampleTrades(true);
      setIncludeSample(true);
      await fetchFilteredTrades({ forceSample: true });
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load sample trades."
      );
    } finally {
      setSampleBusy(false);
    }
  }

  async function handleClearSamples() {
    if (!activeAccount) return;
    if (
      !window.confirm(
        "Delete all sample trades (is_sample = true) from this account?"
      )
    ) {
      return;
    }
    setSampleBusy(true);
    setErrorMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("trades")
        .delete()
        .eq("account_id", activeAccount.id)
        .eq("is_sample", true);
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      setHasSampleTrades(false);
      setIncludeSample(false);
      await fetchFilteredTrades({ forceSample: false });
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to delete sample trades."
      );
    } finally {
      setSampleBusy(false);
    }
  }

  // No account yet
  if (!activeAccount) {
    return (
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-8 text-center">
        <Wallet className="mx-auto h-10 w-10 text-emerald-400" />
        <h1 className="mt-4 text-xl font-semibold text-zinc-100">
          Create your first trading account
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
          Add an Exness Demo or Live account first so your trades, balance, and
          analytics stay strictly separated.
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
              Dashboard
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
            Closed trades only · Grouped in{" "}
            <Link href="/settings" className="text-zinc-300 underline decoration-zinc-700 hover:text-emerald-300">
              {timezone}
            </Link>{" "}
            · Breakeven &le; ${breakevenThresholdUsd.toFixed(2)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasSampleTrades ? (
            <button
              type="button"
              disabled={sampleBusy}
              onClick={handleSeedSamples}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-50"
            >
              {sampleBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Database className="h-3.5 w-3.5 text-sky-400" />
              )}
              Load 15 Sample Trades
            </button>
          ) : (
            <button
              type="button"
              disabled={sampleBusy}
              onClick={handleClearSamples}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
            >
              {sampleBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Delete Sample Trades
            </button>
          )}

          <Link
            href="/trades/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            Log Trade
          </Link>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
        <DateRangePills
          idPrefix="dash"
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
            htmlFor="dash-symbol-filter"
            className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500"
          >
            Symbol
          </label>
          <select
            id="dash-symbol-filter"
            value={symbolFilter}
            onChange={(e) => setSymbolFilter(e.target.value)}
            className="mt-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="ALL">All Symbols</option>
            {availableSymbols.map((sym) => (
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
              for (const k of DASHBOARD_SECTION_KEYS) updates[k] = true;
              setPersistedBooleans(updates);
            }}
            title="Expand all dashboard sections"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Expand</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const updates: Record<string, boolean> = {};
              for (const k of DASHBOARD_SECTION_KEYS) updates[k] = false;
              setPersistedBooleans(updates);
            }}
            title="Collapse all dashboard sections"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Collapse</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchFilteredTrades()}
            aria-label="Refresh dashboard"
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
          Could not load dashboard metrics: {errorMessage}
        </div>
      )}

      {/* Cooldown & Risk Guardrail Banners */}
      <GuardrailBanners
        guardrails={guardrails}
        maxRiskPerTradeUsd={maxRiskPerTradeUsd}
        maxDailyLossUsd={maxDailyLossUsd}
        maxTradesPerDay={maxTradesPerDay}
      />

      {/* Pre-Trade Reminder Panel (Top 3 Rules + Top Active Weakness) */}
      <PreTradeReminderPanel
        topRules={topRules}
        topWeakness={topWeakness}
        guardrails={guardrails}
        maxRiskPerTradeUsd={maxRiskPerTradeUsd}
        maxDailyLossUsd={maxDailyLossUsd}
        maxTradesPerDay={maxTradesPerDay}
      />

      {/* Small sample warning */}
      {stats.closedCount > 0 && stats.closedCount < 30 && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Small sample ({stats.closedCount} closed trade
            {stats.closedCount === 1 ? "" : "s"}): stats are not reliable yet. Aim
            for at least 30 closed trades before drawing conclusions.
          </span>
        </div>
      )}

      {/* Empty state vs Dashboard visualizations */}
      {stats.closedCount === 0 ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center">
            <h2 className="text-lg font-semibold text-zinc-100">
              {hasSampleTrades && !includeSample
                ? "No real closed trades in this filter"
                : "Log your first trade"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              {hasSampleTrades && !includeSample
                ? "You have sample trades loaded. Toggle \"Include sample data\" above to inspect charts, or log your first real trade."
                : "Closed trades (with exit time and P&L) drive your equity curve, R-multiples, daily calendar, and setup breakdowns."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/trades/new"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" />
                Log Your First Trade
              </Link>
              {!hasSampleTrades ? (
                <button
                  type="button"
                  disabled={sampleBusy}
                  onClick={handleSeedSamples}
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-500 disabled:opacity-50"
                >
                  {sampleBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Database className="h-4 w-4 text-sky-400" />
                  )}
                  Load 15 Sample Trades
                </button>
              ) : (
                !includeSample && (
                  <button
                    type="button"
                    onClick={() => setIncludeSample(true)}
                    className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-500"
                  >
                    Turn On Sample Data
                  </button>
                )
              )}
            </div>
          </div>

          <StatsCards
            stats={stats}
            currency={activeAccount.currency}
            breakevenThresholdUsd={breakevenThresholdUsd}
          />
        </div>
      ) : (
        <>
          <CollapsibleSection
            title="Key Performance Metrics"
            subtitle="Net P&L, win rate, profit factor, average R, drawdown, and streaks"
            storageKey="tradelog:dash:stats"
            defaultOpen
            summary={
              <>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    stats.netPnlUsd > 0
                      ? "bg-emerald-500/15 text-emerald-300"
                      : stats.netPnlUsd < 0
                      ? "bg-rose-500/15 text-rose-300"
                      : "bg-zinc-800 text-zinc-300"
                  }`}
                >
                  {stats.netPnlUsd > 0 ? "+" : stats.netPnlUsd < 0 ? "-" : ""}$
                  {Math.abs(stats.netPnlUsd).toFixed(2)}
                </span>
                {stats.winRatePercent != null && (
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                    {stats.winRatePercent.toFixed(1)}% WR
                  </span>
                )}
                {stats.averageR != null && (
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                    {stats.averageR > 0 ? "+" : ""}
                    {stats.averageR.toFixed(2)}R avg
                  </span>
                )}
              </>
            }
          >
            <StatsCards
              stats={stats}
              currency={activeAccount.currency}
              breakevenThresholdUsd={breakevenThresholdUsd}
            />
          </CollapsibleSection>

          <CollapsibleSection
            title="Equity Curve & Drawdown"
            subtitle="Closed-trade account balance progression and peak-to-trough drawdown"
            storageKey="tradelog:dash:equity"
            defaultOpen
            summary={
              <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                {stats.closedCount} pts · Max DD -{stats.maxDrawdownPercent.toFixed(1)}%
              </span>
            }
          >
            <EquityCurveChart
              data={equityCurve}
              startingBalance={equityStartBalance}
            />
          </CollapsibleSection>

          <CollapsibleSection
            title="Daily P&L Calendar"
            subtitle={`Grouped by close date (${timezone}) · Click any day to inspect its trades`}
            storageKey="tradelog:dash:calendar"
            defaultOpen
            summary={
              <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                {closedTrades.length} closed trade{closedTrades.length === 1 ? "" : "s"}
              </span>
            }
          >
            <PnlCalendar
              closedTrades={closedTrades}
              timezone={timezone}
              breakevenThresholdUsd={breakevenThresholdUsd}
            />
          </CollapsibleSection>

          <CollapsibleSection
            title="Outcome & System Breakdowns"
            subtitle="Trade count distributions and Net P&L by 15M entry type"
            storageKey="tradelog:dash:breakdowns"
            defaultOpen
            summary={
              <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                {stats.wins}W / {stats.losses}L / {stats.breakevens}BE
              </span>
            }
          >
            <BreakdownCharts breakdowns={breakdowns} />
          </CollapsibleSection>
        </>
      )}
    </div>
  );
}
