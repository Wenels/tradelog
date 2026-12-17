"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Save,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { DailyReviewRow, JournalEntryRow } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  buildWeeklyReviewSummary,
  getTodayDateKeyInTimezone,
  getWeekBoundsForDateKey,
  shiftDateKey,
  type ClosedReviewTrade,
} from "@/lib/trading/calculations";

type WeeklyReviewSectionProps = {
  userId: string;
  timezone: string;
  breakevenThresholdUsd: number;
  closedTrades: ClosedReviewTrade[];
  dailyReviews: DailyReviewRow[];
  initialWeeklyReflections: JournalEntryRow[];
};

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

export function WeeklyReviewSection({
  userId,
  timezone,
  breakevenThresholdUsd,
  closedTrades,
  dailyReviews,
  initialWeeklyReflections,
}: WeeklyReviewSectionProps) {
  const router = useRouter();
  const todayKey = useMemo(() => getTodayDateKeyInTimezone(timezone), [timezone]);
  const currentWeekBounds = useMemo(
    () => getWeekBoundsForDateKey(todayKey),
    [todayKey]
  );

  const [weekStartKey, setWeekStartKey] = useState(
    currentWeekBounds.weekStartKey
  );
  const weekEndKey = useMemo(
    () => shiftDateKey(weekStartKey, 6),
    [weekStartKey]
  );

  const [reflections, setReflections] = useState<JournalEntryRow[]>(
    initialWeeklyReflections
  );
  const [oneThingToImprove, setOneThingToImprove] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      buildWeeklyReviewSummary(closedTrades, {
        weekStartKey,
        weekEndKey,
        timezone,
        breakevenThresholdUsd,
        includeSample: true, // already filtered by parent toggle
      }),
    [closedTrades, weekStartKey, weekEndKey, timezone, breakevenThresholdUsd]
  );

  const weekDailyReviews = useMemo(
    () =>
      dailyReviews.filter(
        (r) => r.date >= weekStartKey && r.date <= weekEndKey
      ),
    [dailyReviews, weekStartKey, weekEndKey]
  );

  async function handleSaveWeeklyReflection(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!oneThingToImprove.trim()) {
      setErrorMessage("Write your #1 focus to improve next week before saving.");
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const supabase = createClient();
      const title = `Weekly Review: ${weekStartKey} to ${weekEndKey}`;
      const mistakesLine =
        summary.topMistakes.length > 0
          ? summary.topMistakes
              .map((m) => `${m.tag} (${m.count}x, ${formatSignedR(m.totalR)})`)
              .join(", ")
          : "None";
      const emotionsLine =
        summary.lossLinkedEmotions.length > 0
          ? summary.lossLinkedEmotions
              .slice(0, 3)
              .map((em) => `${em.tag} (${em.lossCount} losses)`)
              .join(", ")
          : "None";

      const body = [
        `One thing to improve next week: ${oneThingToImprove.trim()}`,
        "",
        `Auto-Summary (${weekStartKey} → ${weekEndKey}):`,
        `- Closed Trades: ${summary.totalTrades} (${summary.wins}W / ${summary.losses}L / ${summary.breakevens} BE)`,
        `- Net P&L: ${formatSignedUsd(summary.netPnlUsd)} · Total R: ${formatSignedR(summary.totalR)}`,
        `- Plan Followed: ${
          summary.followedPlanPercent != null
            ? `${summary.followedPlanPercent.toFixed(1)}%`
            : "-"
        }`,
        `- Top Mistakes: ${mistakesLine}`,
        `- Loss-Linked Emotions: ${emotionsLine}`,
      ].join("\n");

      const { data, error } = await supabase
        .from("journal_entries")
        .insert({
          user_id: userId,
          date: weekEndKey,
          title,
          type: "weekly reflection",
          mood: null,
          body,
        })
        .select("*")
        .single();

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setReflections((prev) => [data, ...prev]);
      setOneThingToImprove("");
      setSuccessMessage("Saved weekly reflection to your Trading Journal.");
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save weekly reflection."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Week navigator */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Weekly Performance Summary
          </h2>
          <p className="text-xs text-zinc-500">
            Monday–Sunday in {timezone}:{" "}
            <span className="font-mono text-zinc-300">
              {weekStartKey} → {weekEndKey}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWeekStartKey((k) => shiftDateKey(k, -7))}
            aria-label="Previous week"
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-zinc-300 hover:border-zinc-700"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekStartKey(currentWeekBounds.weekStartKey)}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700"
          >
            This Week
          </button>
          <button
            type="button"
            onClick={() => setWeekStartKey((k) => shiftDateKey(k, 7))}
            aria-label="Next week"
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-zinc-300 hover:border-zinc-700"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
            Total Trades
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-zinc-100">
            {summary.totalTrades}
          </p>
          <p className="mt-0.5 font-mono text-xs text-zinc-400">
            {summary.wins}W · {summary.losses}L · {summary.breakevens} BE
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
            Net P&amp;L / R
          </p>
          <p
            className={`mt-1 font-mono text-xl font-bold ${
              summary.netPnlUsd > 0
                ? "text-emerald-400"
                : summary.netPnlUsd < 0
                ? "text-rose-400"
                : "text-zinc-200"
            }`}
          >
            {formatSignedUsd(summary.netPnlUsd)}
          </p>
          <p className="mt-0.5 font-mono text-xs text-zinc-400">
            Total: {formatSignedR(summary.totalR)} · Avg:{" "}
            {formatSignedR(summary.averageR)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
            Plan Followed %
          </p>
          <p
            className={`mt-1 font-mono text-xl font-bold ${
              summary.followedPlanPercent == null
                ? "text-zinc-400"
                : summary.followedPlanPercent >= 80
                ? "text-emerald-400"
                : "text-amber-300"
            }`}
          >
            {summary.followedPlanPercent != null
              ? `${summary.followedPlanPercent.toFixed(1)}%`
              : "-"}
          </p>
          <p className="mt-0.5 font-mono text-xs text-zinc-400">
            {summary.followedPlanCount}/{summary.totalTrades} trades · Checklist:{" "}
            {summary.checklistPassedPercent != null
              ? `${summary.checklistPassedPercent.toFixed(0)}%`
              : "-"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
            Best Day
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-emerald-400">
            {summary.bestDay
              ? formatSignedUsd(summary.bestDay.netPnlUsd)
              : "-"}
          </p>
          <p className="mt-0.5 font-mono text-xs text-zinc-400">
            {summary.bestDay
              ? `${summary.bestDay.dateKey} (${summary.bestDay.tradeCount}t)`
              : "No trades"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
            Worst Day
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-rose-400">
            {summary.worstDay
              ? formatSignedUsd(summary.worstDay.netPnlUsd)
              : "-"}
          </p>
          <p className="mt-0.5 font-mono text-xs text-zinc-400">
            {summary.worstDay
              ? `${summary.worstDay.dateKey} (${summary.worstDay.tradeCount}t)`
              : "No trades"}
          </p>
        </div>
      </div>

      {/* Top 3 Mistakes & Emotions Most Linked to Losses */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Top 3 Mistakes This Week
            </h3>
          </div>
          {summary.topMistakes.length === 0 ? (
            <p className="py-4 text-xs text-zinc-500">
              Zero mistake tags recorded on closed trades this week.
            </p>
          ) : (
            <ul className="space-y-2">
              {summary.topMistakes.map((m, idx) => (
                <li
                  key={m.tag}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2.5 text-xs"
                >
                  <span className="font-medium text-rose-200">
                    #{idx + 1} · {m.tag}
                  </span>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-zinc-400">{m.count}x</span>
                    <span
                      className={
                        m.totalR < 0 ? "text-rose-400" : "text-zinc-300"
                      }
                    >
                      {formatSignedR(m.totalR)}
                    </span>
                    <span
                      className={
                        m.netPnlUsd < 0 ? "text-rose-400" : "text-zinc-300"
                      }
                    >
                      {formatSignedUsd(m.netPnlUsd)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <h3 className="mb-3 text-sm font-semibold text-zinc-100">
            Emotions Most Linked to Losses
          </h3>
          {summary.lossLinkedEmotions.length === 0 ? (
            <p className="py-4 text-xs text-zinc-500">
              No pre-trade emotion tags attached to losing trades this week.
            </p>
          ) : (
            <ul className="space-y-2">
              {summary.lossLinkedEmotions.map((em) => (
                <li
                  key={em.tag}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2.5 text-xs"
                >
                  <span className="font-medium text-sky-200">{em.tag}</span>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-zinc-400">
                      {em.lossCount} loss{em.lossCount === 1 ? "" : "es"} (
                      {em.lossSharePercent.toFixed(0)}%)
                    </span>
                    <span
                      className={
                        (em.avgR ?? 0) < 0 ? "text-rose-400" : "text-zinc-300"
                      }
                    >
                      Avg {formatSignedR(em.avgR)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* One thing to improve next week */}
      <form
        onSubmit={handleSaveWeeklyReflection}
        className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5 space-y-3"
      >
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            One Thing to Improve Next Week
          </h3>
          <p className="text-xs text-zinc-500">
            Saves this focus together with the week&apos;s summary into your Journal as a Weekly Reflection
          </p>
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

        <textarea
          rows={3}
          value={oneThingToImprove}
          onChange={(e) => setOneThingToImprove(e.target.value)}
          placeholder="Example: Only enter after a clean 15M candle close inside a discount/premium FVG — zero market chasing."
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-zinc-500">
            {weekDailyReviews.length} daily review
            {weekDailyReviews.length === 1 ? "" : "s"} logged in this week
          </span>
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
            Save Weekly Reflection
          </button>
        </div>
      </form>

      {/* This week's trades */}
      {summary.trades.length > 0 && (
        <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <h3 className="mb-3 text-sm font-semibold text-zinc-100">
            Closed Trades This Week ({summary.trades.length})
          </h3>
          <div className="space-y-2">
            {summary.trades.map((trade) => (
              <Link
                key={trade.id}
                href={`/trades/${trade.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3.5 py-2 text-xs transition hover:border-zinc-700"
              >
                <div className="flex items-center gap-2.5">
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
                <div className="flex items-center gap-3 font-mono">
                  <span
                    className={
                      trade.r_multiple == null
                        ? "text-zinc-500"
                        : trade.r_multiple >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }
                  >
                    {formatSignedR(trade.r_multiple)}
                  </span>
                  <span
                    className={`font-semibold ${
                      trade.pnl_usd > 0
                        ? "text-emerald-400"
                        : trade.pnl_usd < 0
                        ? "text-rose-400"
                        : "text-zinc-300"
                    }`}
                  >
                    {formatSignedUsd(trade.pnl_usd)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Saved Weekly Reflections */}
      {reflections.length > 0 && (
        <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-zinc-100">
                Saved Weekly Reflections
              </h3>
            </div>
            <Link
              href="/journal"
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              Open Journal →
            </Link>
          </div>
          <div className="space-y-3">
            {reflections.slice(0, 4).map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-zinc-200">
                    {entry.title}
                  </p>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {entry.date}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-xs text-zinc-300">
                  {entry.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
