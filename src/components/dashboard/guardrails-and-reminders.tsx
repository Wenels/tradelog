"use client";

import Link from "next/link";
import {
  AlertOctagon,
  BookMarked,
  CheckCircle2,
  PauseCircle,
  ShieldAlert,
} from "lucide-react";
import type { RuleToRememberRow, WeaknessRow } from "@/types/database";
import type { GuardrailEvaluation } from "@/lib/trading/calculations";

type GuardrailBannersProps = {
  guardrails: GuardrailEvaluation;
  maxRiskPerTradeUsd: number;
  maxDailyLossUsd: number;
  maxTradesPerDay: number;
};

export function GuardrailBanners({
  guardrails,
  maxRiskPerTradeUsd,
  maxDailyLossUsd,
  maxTradesPerDay,
}: GuardrailBannersProps) {
  const showReachedWarning =
    !guardrails.anyBreach &&
    (guardrails.dailyLossReached || guardrails.tradesPerDayReached);

  if (!guardrails.cooldownActive && !guardrails.anyBreach && !showReachedWarning) {
    return null;
  }

  return (
    <div className="space-y-3">
      {/* Cooldown Banner: 2+ consecutive losses */}
      {guardrails.cooldownActive && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
        >
          <div className="flex items-start gap-3">
            <PauseCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold text-amber-100">
                Take a break. Review before the next trade.
              </p>
              <p className="mt-0.5 text-xs text-amber-200/80">
                You have logged {guardrails.currentConsecutiveLosses} losses in a row
                on this account. Step away from the charts and review before placing another order.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/reviews"
              className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/25"
            >
              Open Daily Review
            </Link>
            <Link
              href="/journal"
              className="rounded-lg border border-zinc-700 bg-zinc-900/80 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500"
            >
              Post-Loss Journal
            </Link>
          </div>
        </div>
      )}

      {/* Risk Guardrail Breach Banner */}
      {guardrails.anyBreach && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-rose-500/50 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <div className="flex items-start gap-3">
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold text-rose-100">
                Risk Guardrail Breached Today ({guardrails.todayKey})
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-rose-200/90">
                {guardrails.breachMessages.map((msg) => (
                  <li key={msg}>{msg}</li>
                ))}
              </ul>
            </div>
          </div>

          <Link
            href="/settings"
            className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/25"
          >
            Guardrail Settings
          </Link>
        </div>
      )}

      {/* Limit-Reached Notice (hit exact limit before breaching) */}
      {showReachedWarning && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Daily guardrail limit reached:{" "}
              {guardrails.tradesPerDayReached &&
                `${guardrails.todayTradeCount}/${maxTradesPerDay} trades taken today`}
              {guardrails.tradesPerDayReached && guardrails.dailyLossReached && " · "}
              {guardrails.dailyLossReached &&
                `-$${guardrails.todayLossUsd.toFixed(2)} / -$${maxDailyLossUsd.toFixed(2)} daily loss`}
              {maxRiskPerTradeUsd > 0 && " — stop trading for today."}
            </span>
          </div>
          <Link
            href="/reviews"
            className="font-semibold text-amber-300 underline hover:text-amber-200"
          >
            Log Daily Review →
          </Link>
        </div>
      )}
    </div>
  );
}

type PreTradeReminderPanelProps = {
  topRules: RuleToRememberRow[];
  topWeakness: WeaknessRow | null;
  guardrails: GuardrailEvaluation;
  maxRiskPerTradeUsd: number;
  maxDailyLossUsd: number;
  maxTradesPerDay: number;
};

export function PreTradeReminderPanel({
  topRules,
  topWeakness,
  guardrails,
  maxRiskPerTradeUsd,
  maxDailyLossUsd,
  maxTradesPerDay,
}: PreTradeReminderPanelProps) {
  return (
    <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Pre-Trade Reminder &amp; Today&apos;s Guardrails
          </h2>
          <p className="text-xs text-zinc-500">
            Read your top active rules and watch your top weakness before clicking Buy or Sell
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
          <span
            className={`rounded-md border px-2 py-1 ${
              guardrails.tradesPerDayBreached
                ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                : guardrails.tradesPerDayReached
                ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                : "border-zinc-800 bg-zinc-950 text-zinc-300"
            }`}
          >
            Trades today: {guardrails.todayTradeCount}/{maxTradesPerDay}
          </span>
          <span
            className={`rounded-md border px-2 py-1 ${
              guardrails.dailyLossBreached
                ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                : guardrails.dailyLossReached
                ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                : "border-zinc-800 bg-zinc-950 text-zinc-300"
            }`}
          >
            Today P&amp;L:{" "}
            {guardrails.todayClosedPnlUsd > 0
              ? "+"
              : guardrails.todayClosedPnlUsd < 0
              ? "-"
              : ""}
            ${Math.abs(guardrails.todayClosedPnlUsd).toFixed(2)} (max -$
            {maxDailyLossUsd.toFixed(0)})
          </span>
          <span
            className={`rounded-md border px-2 py-1 ${
              guardrails.riskPerTradeBreached
                ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                : "border-zinc-800 bg-zinc-950 text-zinc-300"
            }`}
          >
            Max risk/trade: ${maxRiskPerTradeUsd.toFixed(0)}
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Top 3 Active Rules */}
        <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookMarked className="h-4 w-4 text-emerald-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Top 3 Rules to Remember
              </h3>
            </div>
            <Link
              href="/psychology"
              className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
            >
              Manage →
            </Link>
          </div>

          {topRules.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No active rules yet.{" "}
              <Link
                href="/psychology"
                className="text-emerald-400 underline hover:text-emerald-300"
              >
                Add rules in Psychology &amp; Rules
              </Link>
              .
            </p>
          ) : (
            <ul className="space-y-2">
              {topRules.map((rule, idx) => (
                <li
                  key={rule.id}
                  className="flex items-start gap-2 text-xs text-zinc-200"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    <span className="font-mono text-zinc-500">{idx + 1}.</span>{" "}
                    {rule.rule_text}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Current Top Active Weakness */}
        <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Top Active Weakness
              </h3>
            </div>
            <Link
              href="/psychology"
              className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
            >
              Weaknesses →
            </Link>
          </div>

          {!topWeakness ? (
            <p className="text-xs text-zinc-500">
              No active weakness flagged.{" "}
              <Link
                href="/psychology"
                className="text-amber-400 underline hover:text-amber-300"
              >
                Track a weakness
              </Link>{" "}
              to keep your biggest leak front and center.
            </p>
          ) : (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-zinc-100">
                  {topWeakness.title}
                </p>
                {topWeakness.linked_mistake_tag && (
                  <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-300">
                    {topWeakness.linked_mistake_tag}
                  </span>
                )}
              </div>
              {topWeakness.trigger && (
                <p className="text-xs text-zinc-400">
                  <span className="text-zinc-500">Trigger:</span>{" "}
                  {topWeakness.trigger}
                </p>
              )}
              {topWeakness.action_plan && (
                <p className="text-xs text-emerald-300">
                  <span className="text-zinc-500">Fix:</span>{" "}
                  {topWeakness.action_plan}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
