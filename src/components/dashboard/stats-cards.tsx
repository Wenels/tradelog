"use client";

import type { DashboardStats } from "@/lib/trading/calculations";

type StatsCardsProps = {
  stats: DashboardStats;
  currency: string;
  breakevenThresholdUsd: number;
};

function formatSignedUsd(value: number): string {
  const abs = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value > 0) return `+$${abs}`;
  if (value < 0) return `-$${abs}`;
  return `$${abs}`;
}

function formatUsd(value: number): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatSignedR(value: number | null): string {
  if (value == null) return "-";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}R`;
}

type StatCardItem = {
  label: string;
  value: string;
  subValue?: string;
  tone: "positive" | "negative" | "neutral";
  explanation: string;
};

export function StatsCards({
  stats,
  currency,
  breakevenThresholdUsd,
}: StatsCardsProps) {
  const netTone =
    stats.netPnlUsd > 0 ? "positive" : stats.netPnlUsd < 0 ? "negative" : "neutral";
  const pfDisplay =
    stats.profitFactor == null
      ? "-"
      : stats.profitFactor === Infinity
      ? "∞"
      : stats.profitFactor.toFixed(2);
  const pfTone =
    stats.profitFactor == null
      ? "neutral"
      : stats.profitFactor === Infinity || stats.profitFactor >= 1
      ? "positive"
      : "negative";

  const cards: StatCardItem[] = [
    {
      label: "Net P&L",
      value: formatSignedUsd(stats.netPnlUsd),
      subValue:
        stats.netPnlPercentOfStarting != null
          ? `${stats.netPnlPercentOfStarting > 0 ? "+" : ""}${stats.netPnlPercentOfStarting.toFixed(2)}% of starting balance`
          : "Starting balance is $0.00",
      tone: netTone,
      explanation: "Sum of closed trade P&L in range; % divided by starting balance.",
    },
    {
      label: `Current Balance (${currency})`,
      value: formatUsd(stats.currentBalance),
      subValue: `Gross +$${stats.grossProfitUsd.toFixed(2)} / -$${stats.grossLossUsd.toFixed(2)}`,
      tone: "neutral",
      explanation: "Account starting balance plus all closed trades on this account.",
    },
    {
      label: "Win Rate",
      value: stats.winRatePercent != null ? `${stats.winRatePercent.toFixed(1)}%` : "-",
      subValue: `${stats.wins}W · ${stats.losses}L · ${stats.breakevens} BE`,
      tone:
        stats.winRatePercent == null
          ? "neutral"
          : stats.winRatePercent >= 50
          ? "positive"
          : "negative",
      explanation: `Wins / (Wins + Losses). Excludes ${stats.breakevens} breakeven (|P&L| <= $${breakevenThresholdUsd.toFixed(2)}).`,
    },
    {
      label: "Profit Factor",
      value: pfDisplay,
      subValue:
        stats.closedCount === 0
          ? "No closed trades"
          : stats.grossLossUsd === 0
          ? "No losses in range"
          : `$${stats.grossProfitUsd.toFixed(2)} / $${stats.grossLossUsd.toFixed(2)}`,
      tone: pfTone,
      explanation: "Gross profit divided by gross loss (∞ when profitable with 0 losses).",
    },
    {
      label: "Average R",
      value: formatSignedR(stats.averageR),
      subValue: `From ${stats.rSampleCount} trade${stats.rSampleCount === 1 ? "" : "s"} with risk`,
      tone:
        stats.averageR == null
          ? "neutral"
          : stats.averageR > 0
          ? "positive"
          : stats.averageR < 0
          ? "negative"
          : "neutral",
      explanation: "Mean R-multiple across closed trades that have risk_usd > 0.",
    },
    {
      label: "Expectancy",
      value:
        stats.expectancyUsd != null ? formatSignedUsd(stats.expectancyUsd) : "-",
      subValue: `In R: ${formatSignedR(stats.expectancyR)} per trade`,
      tone:
        stats.expectancyUsd == null
          ? "neutral"
          : stats.expectancyUsd > 0
          ? "positive"
          : stats.expectancyUsd < 0
          ? "negative"
          : "neutral",
      explanation: "(Win% x Avg Win) - (Loss% x Avg Loss) across decisive trades.",
    },
    {
      label: "Avg Win / Avg Loss",
      value: `${stats.averageWinUsd != null ? formatSignedUsd(stats.averageWinUsd) : "-"} / ${
        stats.averageLossUsd != null ? formatSignedUsd(stats.averageLossUsd) : "-"
      }`,
      subValue: `Best ${stats.largestWinUsd != null ? formatSignedUsd(stats.largestWinUsd) : "-"} · Worst ${
        stats.largestLossUsd != null ? formatSignedUsd(stats.largestLossUsd) : "-"
      }`,
      tone: "neutral",
      explanation: "Mean and extreme P&L for winning vs losing closed trades.",
    },
    {
      label: "Max Drawdown",
      value: formatUsd(stats.maxDrawdownUsd),
      subValue: `${stats.maxDrawdownPercent.toFixed(2)}% peak-to-trough`,
      tone: stats.maxDrawdownUsd > 0 ? "negative" : "neutral",
      explanation: "Largest peak-to-trough drop on the closed-trade equity curve.",
    },
    {
      label: "Trades & Streaks",
      value: `${stats.closedCount} closed`,
      subValue: `Current: ${
        stats.currentStreakType === "none"
          ? "0"
          : `${stats.currentStreakCount} ${stats.currentStreakType === "win" ? "W" : "L"}`
      } · Max ${stats.maxWinStreak}W / ${stats.maxLossStreak}L`,
      tone: "neutral",
      explanation: "Closed trade count, active streak, and longest win/loss streaks.",
    },
  ];

  const toneClass: Record<StatCardItem["tone"], string> = {
    positive: "text-emerald-400",
    negative: "text-rose-400",
    neutral: "text-zinc-100",
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <div
          key={card.label}
          title={card.explanation}
          className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4"
        >
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            {card.label}
          </p>
          <p className={`mt-1.5 font-mono text-xl font-bold ${toneClass[card.tone]}`}>
            {card.value}
          </p>
          {card.subValue && (
            <p className="mt-1 font-mono text-xs text-zinc-300">{card.subValue}</p>
          )}
          <p className="mt-2 text-[11px] leading-snug text-zinc-500">
            {card.explanation}
          </p>
        </div>
      ))}
    </div>
  );
}
