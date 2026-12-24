"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Edit3,
  Loader2,
  Save,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { DailyReviewRow, MarketCondition } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  buildDailyPnlMap,
  buildMonthCalendarGrid,
  getTodayDateKeyInTimezone,
  type ClosedReviewTrade,
} from "@/lib/trading/calculations";
import { CollapsibleSection } from "@/components/ui/collapsible-section";

type DailyReviewSectionProps = {
  userId: string;
  timezone: string;
  breakevenThresholdUsd: number;
  closedTrades: ClosedReviewTrade[];
  reviews: DailyReviewRow[];
  onReviewsChange: (next: DailyReviewRow[]) => void;
};

const MARKET_CONDITIONS: Array<{ value: MarketCondition; label: string }> = [
  { value: "trending", label: "Trending" },
  { value: "ranging", label: "Ranging" },
  { value: "news", label: "News / Volatile" },
];

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function formatSignedUsd(v: number, compact = false): string {
  const abs = Math.abs(v);
  const str =
    compact && abs >= 1000
      ? `${(abs / 1000).toFixed(1)}k`
      : abs.toFixed(compact ? 0 : 2);
  if (v > 0) return `+$${str}`;
  if (v < 0) return `-$${str}`;
  return `$${str}`;
}

export function DailyReviewSection({
  userId,
  timezone,
  breakevenThresholdUsd,
  closedTrades,
  reviews,
  onReviewsChange,
}: DailyReviewSectionProps) {
  const router = useRouter();
  const todayKey = useMemo(() => getTodayDateKeyInTimezone(timezone), [timezone]);

  const initialYM = useMemo(() => {
    const [y, m] = todayKey.split("-").map(Number);
    return {
      year: y || new Date().getUTCFullYear(),
      month: m || new Date().getUTCMonth() + 1,
    };
  }, [todayKey]);

  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  const reviewByDate = useMemo(() => {
    const map = new Map<string, DailyReviewRow>();
    for (const r of reviews) {
      map.set(r.date, r);
    }
    return map;
  }, [reviews]);

  const existingReview = reviewByDate.get(selectedDate) ?? null;

  const [marketCondition, setMarketCondition] = useState<MarketCondition>(
    existingReview?.market_condition ?? "trending"
  );
  const [rulesScore, setRulesScore] = useState<number>(
    existingReview?.followed_rules_score ?? 4
  );
  const [whatWentWell, setWhatWentWell] = useState<string>(
    existingReview?.what_went_well ?? ""
  );
  const [whatToImprove, setWhatToImprove] = useState<string>(
    existingReview?.what_to_improve ?? ""
  );

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [expandedReviewIds, setExpandedReviewIds] = useState<Record<string, boolean>>({});
  const [showAllReviews, setShowAllReviews] = useState(false);

  function toggleReviewExpanded(id: string) {
    setExpandedReviewIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  }

  function setAllReviewsExpanded(expanded: boolean) {
    const next: Record<string, boolean> = {};
    for (const r of reviews) {
      next[r.id] = expanded;
    }
    setExpandedReviewIds(next);
  }

  function selectDate(nextDate: string) {
    setSelectedDate(nextDate);
    setErrorMessage(null);
    setSuccessMessage(null);
    const found = reviewByDate.get(nextDate);
    setMarketCondition(found?.market_condition ?? "trending");
    setRulesScore(found?.followed_rules_score ?? 4);
    setWhatWentWell(found?.what_went_well ?? "");
    setWhatToImprove(found?.what_to_improve ?? "");
  }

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
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      month: "long",
      year: "numeric",
    }).format(new Date(Date.UTC(viewYear, viewMonth - 1, 1)));
  }, [viewYear, viewMonth]);

  const selectedDayTrades = dailyMap.get(selectedDate)?.trades ?? [];
  const selectedDayNetPnl = dailyMap.get(selectedDate)?.netPnlUsd ?? 0;

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("daily_reviews")
        .upsert(
          {
            user_id: userId,
            date: selectedDate,
            market_condition: marketCondition,
            followed_rules_score: rulesScore,
            what_went_well: whatWentWell.trim() || null,
            what_to_improve: whatToImprove.trim() || null,
          },
          { onConflict: "user_id,date" }
        )
        .select("*")
        .single();

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      const filtered = reviews.filter((r) => r.date !== selectedDate);
      onReviewsChange(
        [data, ...filtered].sort((a, b) => b.date.localeCompare(a.date))
      );
      setSuccessMessage(`Daily review saved for ${selectedDate}.`);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save daily review."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!existingReview) return;
    if (!window.confirm(`Delete daily review for ${selectedDate}?`)) return;
    setDeleting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("daily_reviews")
        .delete()
        .eq("id", existingReview.id);
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      onReviewsChange(reviews.filter((r) => r.id !== existingReview.id));
      setWhatWentWell("");
      setWhatToImprove("");
      setRulesScore(4);
      setMarketCondition("trending");
      setSuccessMessage(`Deleted review for ${selectedDate}.`);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to delete daily review."
      );
    } finally {
      setDeleting(false);
    }
  }

  function prevMonth() {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        {/* Left: Green/Red Daily P&L + Review Status Calendar */}
        <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarCheck2 className="h-4 w-4 text-emerald-400" />
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Daily Review &amp; P&amp;L Calendar
                </h2>
                <p className="text-xs text-zinc-500">
                  Click any day to log or edit your review ({timezone})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Previous month"
                className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:border-zinc-700"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[125px] text-center text-xs font-semibold text-zinc-100">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Next month"
                className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:border-zinc-700"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewYear(initialYM.year);
                  setViewMonth(initialYM.month);
                  selectDate(todayKey);
                }}
                className="ml-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700"
              >
                Today
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            {WEEKDAY_HEADERS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 space-y-1">
            {calendar.weeks.map((week) => (
              <div key={week.weekIndex} className="grid grid-cols-7 gap-1">
                {week.days.map((cell) => {
                  const hasTrades = Boolean(
                    cell.summary && cell.summary.tradeCount > 0
                  );
                  const pnl = cell.summary?.netPnlUsd ?? 0;
                  const review = reviewByDate.get(cell.dateKey);
                  const isSelected = selectedDate === cell.dateKey;

                  let colorClass =
                    "border-zinc-800/80 bg-zinc-950/50 text-zinc-400 hover:border-zinc-700";
                  if (!cell.inCurrentMonth) {
                    colorClass =
                      "border-zinc-900 bg-zinc-950/20 text-zinc-700 hover:border-zinc-800";
                  } else if (hasTrades) {
                    if (pnl > 0) {
                      colorClass =
                        "border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:border-emerald-400";
                    } else if (pnl < 0) {
                      colorClass =
                        "border-rose-500/40 bg-rose-500/15 text-rose-200 hover:border-rose-400";
                    } else {
                      colorClass =
                        "border-zinc-600 bg-zinc-800/80 text-zinc-200 hover:border-zinc-400";
                    }
                  }

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => selectDate(cell.dateKey)}
                      className={`flex min-h-[60px] flex-col justify-between rounded-lg border p-1.5 text-left transition ${colorClass} ${
                        isSelected
                          ? "ring-2 ring-emerald-400"
                          : cell.isToday
                          ? "ring-1 ring-sky-400/70"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold">
                          {cell.dayOfMonth}
                        </span>
                        {review && (
                          <span
                            title={`Reviewed · Score ${review.followed_rules_score ?? "-"}/5 (${review.market_condition})`}
                            className="rounded bg-sky-500/20 px-1 text-[9px] font-mono font-semibold text-sky-300"
                          >
                            {review.followed_rules_score ?? "✓"}★
                          </span>
                        )}
                      </div>

                      {hasTrades ? (
                        <span className="font-mono text-[10px] font-bold leading-tight">
                          {formatSignedUsd(pnl, true)}
                        </span>
                      ) : (
                        <span className="text-[9px] text-zinc-600">
                          {review ? review.market_condition.slice(0, 3) : ""}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-zinc-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-emerald-500/40" /> Profit day
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-rose-500/40" /> Loss day
            </span>
            <span className="flex items-center gap-1.5">
              <span className="rounded bg-sky-500/20 px-1 font-mono text-[9px] text-sky-300">
                4★
              </span>
              Daily review saved
            </span>
          </div>
        </section>

        {/* Right: Daily Review Form */}
        <section className="space-y-4">
          <form
            onSubmit={handleSave}
            className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  {existingReview ? "Edit Daily Review" : "Log Daily Review"}
                </h3>
                <p className="text-xs text-zinc-500">
                  Date:{" "}
                  <span className="font-mono text-zinc-300">{selectedDate}</span>
                  {selectedDayTrades.length > 0 && (
                    <span
                      className={`ml-2 font-mono font-semibold ${
                        selectedDayNetPnl >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }`}
                    >
                      ({selectedDayTrades.length}t · {formatSignedUsd(selectedDayNetPnl)})
                    </span>
                  )}
                </p>
              </div>

              <input
                type="date"
                aria-label="Review date"
                value={selectedDate}
                onChange={(e) => selectDate(e.target.value)}
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
              >
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {successMessage}
              </div>
            )}

            <div>
              <span className="mb-1.5 block text-xs font-medium text-zinc-400">
                Market Condition
              </span>
              <div className="grid grid-cols-3 gap-2">
                {MARKET_CONDITIONS.map((cond) => (
                  <button
                    key={cond.value}
                    type="button"
                    onClick={() => setMarketCondition(cond.value)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                      marketCondition === cond.value
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {cond.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-zinc-400">
                Followed Rules Score (1 = broke plan · 5 = strict discipline)
              </span>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((score) => (
                  <button
                    key={score}
                    type="button"
                    onClick={() => setRulesScore(score)}
                    className={`rounded-lg border py-2 font-mono text-xs font-semibold transition ${
                      rulesScore === score
                        ? score >= 4
                          ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                          : score === 3
                          ? "border-sky-500/60 bg-sky-500/15 text-sky-300"
                          : "border-rose-500/60 bg-rose-500/15 text-rose-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {score} / 5
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="review-went-well"
                className="mb-1 block text-xs font-medium text-zinc-400"
              >
                What Went Well
              </label>
              <textarea
                id="review-went-well"
                rows={3}
                value={whatWentWell}
                onChange={(e) => setWhatWentWell(e.target.value)}
                placeholder="Did I wait for 4H bias alignment and 15M mitigation? Stay out of ranges?"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="review-improve"
                className="mb-1 block text-xs font-medium text-zinc-400"
              >
                What to Improve
              </label>
              <textarea
                id="review-improve"
                rows={3}
                value={whatToImprove}
                onChange={(e) => setWhatToImprove(e.target.value)}
                placeholder="Any hesitation, early entry, or rule drift to tighten tomorrow..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {existingReview ? (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                >
                  {deleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Delete
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {existingReview ? "Update Review" : "Save Daily Review"}
              </button>
            </div>
          </form>

          {/* Closed trades on selected date */}
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Closed Trades on {selectedDate}
            </h4>
            {selectedDayTrades.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-500">
                No closed trades logged for this date on the active account.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {selectedDayTrades.map((trade) => (
                  <Link
                    key={trade.id}
                    href={`/trades/${trade.id}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs transition hover:border-zinc-700"
                  >
                    <div className="flex items-center gap-2">
                      {trade.direction === "buy" ? (
                        <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
                      )}
                      <span className="font-mono font-semibold text-zinc-100">
                        {trade.symbol}
                      </span>
                      <span className="text-zinc-500">
                        {trade.entry_type ?? "Untagged"} ·{" "}
                        {trade.followed_plan ? "Followed Plan" : "Broke Plan"}
                      </span>
                    </div>
                    <span
                      className={`font-mono font-semibold ${
                        trade.pnl_usd > 0
                          ? "text-emerald-400"
                          : trade.pnl_usd < 0
                          ? "text-rose-400"
                          : "text-zinc-300"
                      }`}
                    >
                      {formatSignedUsd(trade.pnl_usd)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent Daily Reviews */}
      {reviews.length > 0 && (() => {
        const visibleReviews = showAllReviews ? reviews : reviews.slice(0, 6);
        const allVisibleExpanded =
          visibleReviews.length > 0 &&
          visibleReviews.every((r) => Boolean(expandedReviewIds[r.id]));

        return (
          <CollapsibleSection
            title={`Recent Daily Reviews (${reviews.length})`}
            subtitle="Click any card to read the full reflection, or edit to load it into the form above"
            storageKey="tradelog:reviews:recent-daily"
            defaultOpen
            headerActions={
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAllReviewsExpanded(!allVisibleExpanded)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
                >
                  {allVisibleExpanded ? (
                    <>
                      <ChevronsDownUp className="h-3.5 w-3.5" />
                      Collapse Cards
                    </>
                  ) : (
                    <>
                      <ChevronsUpDown className="h-3.5 w-3.5" />
                      Expand All
                    </>
                  )}
                </button>
                {reviews.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllReviews((prev) => !prev)}
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-emerald-400 transition hover:border-zinc-700 hover:text-emerald-300"
                  >
                    {showAllReviews ? "Show Recent 6" : `Show All (${reviews.length})`}
                  </button>
                )}
              </div>
            }
          >
            <div className="grid items-start gap-3 md:grid-cols-2 lg:grid-cols-3">
              {visibleReviews.map((rev) => {
                const isExpanded = Boolean(expandedReviewIds[rev.id]);
                const dayPnl = dailyMap.get(rev.date);

                return (
                  <article
                    key={rev.id}
                    className={`rounded-xl border p-3.5 transition ${
                      selectedDate === rev.date
                        ? "border-emerald-500/50 bg-emerald-500/5"
                        : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleReviewExpanded(rev.id)}
                        aria-expanded={isExpanded}
                        className="flex items-center gap-1.5 text-left font-mono text-xs font-semibold text-zinc-200 hover:text-white"
                      >
                        <ChevronDown
                          className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 ${
                            isExpanded ? "rotate-0" : "-rotate-90"
                          }`}
                        />
                        {rev.date}
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        {dayPnl && dayPnl.tradeCount > 0 && (
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono font-semibold ${
                              dayPnl.netPnlUsd > 0
                                ? "bg-emerald-500/15 text-emerald-300"
                                : dayPnl.netPnlUsd < 0
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-zinc-800 text-zinc-300"
                            }`}
                          >
                            {formatSignedUsd(dayPnl.netPnlUsd)}
                          </span>
                        )}
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 capitalize text-zinc-300">
                          {rev.market_condition}
                        </span>
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-sky-300">
                          {rev.followed_rules_score ?? "-"}/5
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleReviewExpanded(rev.id)}
                      className="mt-2 block w-full text-left focus:outline-none"
                    >
                      {rev.what_went_well && (
                        <p
                          className={`whitespace-pre-wrap text-xs leading-relaxed text-zinc-300 ${
                            isExpanded ? "" : "line-clamp-2"
                          }`}
                        >
                          <span className="font-semibold text-emerald-400">+ </span>
                          {rev.what_went_well}
                        </p>
                      )}
                      {rev.what_to_improve && (
                        <p
                          className={`mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-amber-300/90 ${
                            isExpanded ? "" : "line-clamp-2"
                          }`}
                        >
                          <span className="font-semibold">→ </span>
                          {rev.what_to_improve}
                        </p>
                      )}
                      {!rev.what_went_well && !rev.what_to_improve && (
                        <p className="text-xs italic text-zinc-500">
                          No notes written for this day.
                        </p>
                      )}
                    </button>

                    <div className="mt-3 flex items-center justify-between border-t border-zinc-800/70 pt-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => toggleReviewExpanded(rev.id)}
                        className="font-medium text-zinc-400 transition hover:text-zinc-200"
                      >
                        {isExpanded ? "Show less" : "Read full review"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          selectDate(rev.date);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="inline-flex items-center gap-1 font-medium text-emerald-400 transition hover:text-emerald-300"
                      >
                        <Edit3 className="h-3 w-3" />
                        {selectedDate === rev.date ? "Editing" : "Edit"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </CollapsibleSection>
        );
      })()}
    </div>
  );
}
