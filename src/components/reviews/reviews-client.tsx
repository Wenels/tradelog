"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Wallet } from "lucide-react";
import type {
  AccountRow,
  DailyReviewRow,
  JournalEntryRow,
} from "@/types/database";
import {
  sortClosedTradesAscending,
  type ClosedReviewTrade,
  type ReviewTradeInput,
} from "@/lib/trading/calculations";
import { DailyReviewSection } from "./daily-review-section";
import { WeeklyReviewSection } from "./weekly-review-section";

type ReviewsClientProps = {
  userId: string;
  activeAccount: AccountRow | null;
  timezone: string;
  breakevenThresholdUsd: number;
  initialTrades: ReviewTradeInput[];
  initialReviews: DailyReviewRow[];
  initialWeeklyReflections: JournalEntryRow[];
  initialError?: string | null;
};

export function ReviewsClient({
  userId,
  activeAccount,
  timezone,
  breakevenThresholdUsd,
  initialTrades,
  initialReviews,
  initialWeeklyReflections,
  initialError = null,
}: ReviewsClientProps) {
  const [activeTab, setActiveTab] = useState<"daily" | "weekly">("daily");
  const [includeSample, setIncludeSample] = useState(false);
  const [reviews, setReviews] = useState<DailyReviewRow[]>(initialReviews);

  const closedTrades = useMemo(
    () =>
      sortClosedTradesAscending(
        initialTrades.filter(
          (t): t is ClosedReviewTrade =>
            t.close_time != null &&
            t.pnl_usd != null &&
            (includeSample || !t.is_sample)
        )
      ),
    [initialTrades, includeSample]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
              Daily &amp; Weekly Reviews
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
            End-of-day accountability calendar and weekly performance auto-summary ({timezone})
          </p>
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
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("daily")}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
            activeTab === "daily"
              ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
              : "bg-zinc-900/60 text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Daily Review &amp; Calendar
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("weekly")}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
            activeTab === "weekly"
              ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
              : "bg-zinc-900/60 text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Weekly Auto-Summary
        </button>
      </div>

      {errorMessage(initialError)}

      {!activeAccount && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 text-xs text-zinc-300">
          <span className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-400" />
            Create a Demo or Live account so trade P&amp;L populates your review calendar and weekly stats.
          </span>
          <Link
            href="/accounts"
            className="font-semibold text-emerald-400 hover:text-emerald-300"
          >
            Go to Accounts →
          </Link>
        </div>
      )}

      {activeTab === "daily" ? (
        <DailyReviewSection
          userId={userId}
          timezone={timezone}
          breakevenThresholdUsd={breakevenThresholdUsd}
          closedTrades={closedTrades}
          reviews={reviews}
          onReviewsChange={setReviews}
        />
      ) : (
        <WeeklyReviewSection
          userId={userId}
          timezone={timezone}
          breakevenThresholdUsd={breakevenThresholdUsd}
          closedTrades={closedTrades}
          dailyReviews={reviews}
          initialWeeklyReflections={initialWeeklyReflections}
        />
      )}
    </div>
  );
}

function errorMessage(err: string | null) {
  if (!err) return null;
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
    >
      {err}
    </div>
  );
}
