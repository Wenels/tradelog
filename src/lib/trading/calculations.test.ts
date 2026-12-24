import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeAfterConsecutiveLosses,
  analyzeBreakevenCost,
  analyzeEmotionsBefore,
  analyzeMentalState,
  analyzeMistakeCosts,
  analyzePlannedVsAchievedRR,
  analyzeStreaks,
  autoDetectExnessMapping,
  buildCsvImportCandidates,
  buildDailyPnlMap,
  buildDashboardBreakdowns,
  buildEdgeAnalytics,
  buildEquityCurve,
  buildMonthCalendarGrid,
  buildTimeHeatmap,
  buildWeeklyMistakeSeries,
  buildWeeklyReviewSummary,
  calculateAccountBalance,
  calculateGrossPnlUsd,
  calculateMaxDrawdown,
  calculatePips,
  calculatePlannedRR,
  calculatePositionSize,
  calculateRiskPercent,
  calculateRiskUsdFromLot,
  calculateRMultiple,
  classifyTradeOutcome,
  countMistakeOccurrences,
  createChecklistItemKey,
  evaluateAccountGuardrails,
  exportTradesToCsv,
  filterDashboardTrades,
  formatChecklistItemLabel,
  formatDateKeyInTimezone,
  getContractSize,
  getDateRangeDateKeys,
  getEntryTypeShortLabel,
  getPipSize,
  getPipValueForLot,
  getPipValuePerLot,
  getSupportedIanaTimezones,
  getWeekBoundsForDateKey,
  isValidIanaTimezone,
  normalizeClosedTrades,
  normalizeImportedSymbol,
  parseCsvText,
  parseCsvTimestamp,
  shiftDateKey,
  summarizeDashboardStats,
  summarizePortfolio,
  type AnalyticsTradeInput,
  type ClosedAnalyticsTrade,
  type ClosedDashboardTrade,
  type ClosedPsychologyTrade,
  type DashboardTradeInput,
  type PsychologyTradeInput,
  type ReviewTradeInput,
} from "./calculations.ts";
import type { AccountRow, TradeRow } from "../../types/database.ts";

describe("pip size and contract math", () => {
  it("resolves symbol pip sizes and contract sizes", () => {
    assert.equal(getPipSize("XAUUSD"), 0.1);
    assert.equal(getPipSize("xauusd", { XAUUSD: 0.1 }), 0.1);
    assert.equal(getPipSize("EURUSD"), 0.0001);
    assert.equal(getPipSize("GBPAUD"), 0.0001);
    assert.equal(getContractSize("XAUUSD"), 100);
    assert.equal(getContractSize("EURUSD"), 100000);
    assert.equal(getPipValuePerLot("XAUUSD", 0.1), 10);
  });

  it("calculates pips for XAUUSD and FX pairs", () => {
    assert.equal(calculatePips(2650.0, 2645.0, 0.1), 50);
    assert.equal(calculatePips(2650.0, 2670.0, 0.1), 200);
    assert.equal(calculatePips(1.085, 1.0825, 0.0001), 25);
  });

  it("computes XAUUSD pip values and dollar risk at 0.01, 0.02, and 0.10 lots", () => {
    // XAUUSD pip size = 0.1, contract size = 100 oz => $10/pip per 1.00 lot
    assert.equal(getPipValueForLot(0.01, "XAUUSD", 0.1), 0.1);
    assert.equal(getPipValueForLot(0.02, "XAUUSD", 0.1), 0.2);
    assert.equal(getPipValueForLot(0.1, "XAUUSD", 0.1), 1);

    assert.equal(
      calculateRiskUsdFromLot({
        lotSize: 0.01,
        slPips: 50,
        symbol: "XAUUSD",
        pipSize: 0.1,
      }),
      5
    );
    assert.equal(
      calculateRiskUsdFromLot({
        lotSize: 0.02,
        slPips: 50,
        symbol: "XAUUSD",
        pipSize: 0.1,
      }),
      10
    );
    assert.equal(
      calculateRiskUsdFromLot({
        lotSize: 0.1,
        slPips: 50,
        symbol: "XAUUSD",
        pipSize: 0.1,
      }),
      50
    );
  });
});

describe("position size calculator", () => {
  it("sizes XAUUSD accurately at 0.01, 0.02, and 0.10 lots", () => {
    const lot001 = calculatePositionSize({
      accountBalance: 500,
      riskPercent: 1,
      symbol: "XAUUSD",
      pipSize: 0.1,
      entryPrice: 2650.0,
      stopLoss: 2645.0,
    });
    assert.equal(lot001.valid, true);
    assert.equal(lot001.slPips, 50);
    assert.equal(lot001.targetRiskUsd, 5);
    assert.equal(lot001.suggestedLotSize, 0.01);
    assert.equal(lot001.pipValueAtSuggestedLot, 0.1);
    assert.equal(lot001.actualRiskUsd, 5);
    assert.equal(lot001.actualRiskPercent, 1);

    const lot002 = calculatePositionSize({
      accountBalance: 1000,
      riskPercent: 1,
      symbol: "XAUUSD",
      pipSize: 0.1,
      entryPrice: 2650.0,
      stopLoss: 2645.0,
    });
    assert.equal(lot002.suggestedLotSize, 0.02);
    assert.equal(lot002.pipValueAtSuggestedLot, 0.2);
    assert.equal(lot002.actualRiskUsd, 10);

    const lot010 = calculatePositionSize({
      accountBalance: 5000,
      riskPercent: 1,
      symbol: "XAUUSD",
      pipSize: 0.1,
      entryPrice: 2650.0,
      stopLoss: 2645.0,
    });
    assert.equal(lot010.suggestedLotSize, 0.1);
    assert.equal(lot010.pipValueAtSuggestedLot, 1);
    assert.equal(lot010.actualRiskUsd, 50);
  });

  it("rounds lot size DOWN to 0.01 step so risk never exceeds target", () => {
    // Balance $1000 * 1.4% = $14.00 target; 50 pips on XAUUSD => 0.028 raw => must floor to 0.02
    const result = calculatePositionSize({
      accountBalance: 1000,
      riskPercent: 1.4,
      symbol: "XAUUSD",
      pipSize: 0.1,
      slPipsOverride: 50,
    });
    assert.equal(result.rawLotSize, 0.028);
    assert.equal(result.suggestedLotSize, 0.02);
    assert.equal(result.actualRiskUsd, 10);
    assert.equal(result.actualRiskPercent, 1);
    assert.ok(result.actualRiskUsd <= result.targetRiskUsd);
  });

  it("warns and returns 0 suggested lots when 0.01 minimum lot already exceeds chosen risk %", () => {
    // Balance $500 * 1% = $5 target; 100 pips SL => 0.01 lot risks $10 (2%)
    const result = calculatePositionSize({
      accountBalance: 500,
      riskPercent: 1,
      symbol: "XAUUSD",
      pipSize: 0.1,
      slPipsOverride: 100,
    });
    assert.equal(result.valid, true);
    assert.equal(result.belowMinLot, true);
    assert.equal(result.suggestedLotSize, 0);
    assert.equal(result.minLotRiskUsd, 10);
    assert.equal(result.minLotRiskPercent, 2);
    assert.ok(result.warnings.some((w) => w.includes("Minimum lot (0.01)")));
  });

  it("warns when calculated risk exceeds max_risk_per_trade_usd setting", () => {
    const result = calculatePositionSize({
      accountBalance: 10000,
      riskPercent: 1,
      symbol: "XAUUSD",
      pipSize: 0.1,
      slPipsOverride: 50,
      maxRiskPerTradeUsd: 50,
    });
    assert.equal(result.suggestedLotSize, 0.2);
    assert.equal(result.actualRiskUsd, 100);
    assert.equal(result.exceedsMaxRiskSetting, true);
    assert.ok(result.warnings.some((w) => w.includes("max risk per trade")));
  });
});

describe("R-multiple and portfolio metrics", () => {
  it("computes R-multiple, risk %, and planned R:R", () => {
    assert.equal(calculateRMultiple(125, 50), 2.5);
    assert.equal(calculateRMultiple(-50, 50), -1);
    assert.equal(calculateRMultiple(50, 0), null);
    assert.equal(calculateRiskPercent(25, 2500), 1);
    assert.equal(calculatePlannedRR(50, 200), 4);
    assert.equal(
      calculateGrossPnlUsd({
        symbol: "XAUUSD",
        direction: "sell",
        lotSize: 0.02,
        entryPrice: 3650.105,
        exitPrice: 3662.21,
      }),
      -24.21
    );
    assert.equal(
      calculateGrossPnlUsd({
        symbol: "XAUUSD",
        direction: "buy",
        lotSize: 0.02,
        entryPrice: 2650,
        exitPrice: 2670,
      }),
      40
    );
    assert.equal(
      calculateGrossPnlUsd({
        symbol: "GBPAUD",
        direction: "buy",
        lotSize: 0.05,
        entryPrice: 1.94,
        exitPrice: 1.95,
      }),
      null
    );
  });

  it("summarizes account balance, profit factor, expectancy, drawdown, and streaks", () => {
    const trades = [
      { open_time: "2026-11-01T08:00:00Z", pnl_usd: 100, risk_usd: 50, r_multiple: 2 },
      { open_time: "2026-11-02T08:00:00Z", pnl_usd: -50, risk_usd: 50, r_multiple: -1 },
      { open_time: "2026-11-03T08:00:00Z", pnl_usd: -50, risk_usd: 50, r_multiple: -1 },
      { open_time: "2026-11-04T08:00:00Z", pnl_usd: 150, risk_usd: 50, r_multiple: 3 },
    ];

    assert.equal(calculateAccountBalance(1000, trades), 1150);

    const dd = calculateMaxDrawdown(trades, 1000);
    // Peak after trade 1 = 1100; drops to 1000 after two -50 losses => $100 drawdown (9.09%)
    assert.equal(dd.maxDrawdownUsd, 100);
    assert.equal(dd.maxDrawdownPercent, 9.09);

    const summary = summarizePortfolio(trades, 1000);
    assert.equal(summary.closedCount, 4);
    assert.equal(summary.wins, 2);
    assert.equal(summary.losses, 2);
    assert.equal(summary.winRatePercent, 50);
    assert.equal(summary.profitFactor, 2.5);
    assert.equal(summary.averageR, 0.75);
    assert.equal(summary.expectancyR, 0.75);
    assert.equal(summary.expectancyUsd, 37.5);
    assert.equal(summary.maxLossStreak, 2);
    assert.equal(summary.maxWinStreak, 1);
  });
});

function makeTrade(
  overrides: Partial<DashboardTradeInput> & { id: string }
): DashboardTradeInput {
  return {
    symbol: "XAUUSD",
    direction: "buy",
    open_time: "2026-11-10T08:00:00Z",
    close_time: "2026-11-10T10:00:00Z",
    pnl_usd: 100,
    risk_usd: 50,
    r_multiple: 2,
    session: "London",
    entry_type: "FVG",
    is_sample: false,
    ...overrides,
  };
}

describe("Phase 4: IANA timezone validation and date grouping", () => {
  it("validates real IANA timezone names and rejects invalid values", () => {
    assert.equal(isValidIanaTimezone("Africa/Nairobi"), true);
    assert.equal(isValidIanaTimezone("UTC"), true);
    assert.equal(isValidIanaTimezone("America/New_York"), true);
    assert.equal(isValidIanaTimezone("Europe/London"), true);
    assert.equal(isValidIanaTimezone(""), false);
    assert.equal(isValidIanaTimezone("UTC+3"), false);
    assert.equal(isValidIanaTimezone("GMT+3"), false);
    assert.equal(isValidIanaTimezone("Mars/Olympus"), false);
    assert.equal(isValidIanaTimezone(" Africa/Nairobi "), false);
    assert.ok(getSupportedIanaTimezones().includes("Africa/Nairobi"));
  });

  it("groups trades by close date in Africa/Nairobi (UTC+3)", () => {
    // 2026-11-30T21:30:00Z is 2026-12-01 00:30 in Africa/Nairobi (UTC+3)
    assert.equal(
      formatDateKeyInTimezone("2026-11-30T21:30:00Z", "Africa/Nairobi"),
      "2026-12-01"
    );
    assert.equal(
      formatDateKeyInTimezone("2026-11-30T21:30:00Z", "UTC"),
      "2026-11-30"
    );

    const fixedNow = new Date("2026-11-18T12:00:00Z"); // Wednesday
    assert.deepEqual(
      getDateRangeDateKeys({
        preset: "this_week",
        timezone: "Africa/Nairobi",
        now: fixedNow,
      }),
      { startKey: "2026-11-16", endKey: "2026-11-22" }
    );
    assert.deepEqual(
      getDateRangeDateKeys({
        preset: "this_month",
        timezone: "Africa/Nairobi",
        now: fixedNow,
      }),
      { startKey: "2026-11-01", endKey: "2026-11-30" }
    );
  });
});

describe("Phase 4: Dashboard stats edge cases", () => {
  it("handles no trades cleanly without NaN or division by zero", () => {
    const stats = summarizeDashboardStats([], {
      startingBalance: 0,
      breakevenThresholdUsd: 0.5,
    });
    assert.equal(stats.closedCount, 0);
    assert.equal(stats.netPnlUsd, 0);
    assert.equal(stats.netPnlPercentOfStarting, null);
    assert.equal(stats.currentBalance, 0);
    assert.equal(stats.winRatePercent, null);
    assert.equal(stats.profitFactor, null);
    assert.equal(stats.averageR, null);
    assert.equal(stats.expectancyR, null);
    assert.equal(stats.expectancyUsd, null);
    assert.equal(stats.averageWinUsd, null);
    assert.equal(stats.averageLossUsd, null);
    assert.equal(stats.largestWinUsd, null);
    assert.equal(stats.largestLossUsd, null);
    assert.equal(stats.maxDrawdownUsd, 0);
    assert.equal(stats.maxDrawdownPercent, 0);
    assert.equal(stats.currentStreakType, "none");
    assert.equal(stats.currentStreakCount, 0);
  });

  it("handles all wins (profit factor = Infinity, zero drawdown)", () => {
    const trades: ClosedDashboardTrade[] = [
      makeTrade({ id: "t1", close_time: "2026-11-01T10:00:00Z", pnl_usd: 100, risk_usd: 50, r_multiple: 2 }) as ClosedDashboardTrade,
      makeTrade({ id: "t2", close_time: "2026-11-02T10:00:00Z", pnl_usd: 150, risk_usd: 50, r_multiple: 3 }) as ClosedDashboardTrade,
    ];
    const stats = summarizeDashboardStats(trades, {
      startingBalance: 1000,
      breakevenThresholdUsd: 0.5,
    });
    assert.equal(stats.wins, 2);
    assert.equal(stats.losses, 0);
    assert.equal(stats.winRatePercent, 100);
    assert.equal(stats.profitFactor, Infinity);
    assert.equal(stats.averageR, 2.5);
    assert.equal(stats.expectancyUsd, 125);
    assert.equal(stats.expectancyR, 2.5);
    assert.equal(stats.averageLossUsd, null);
    assert.equal(stats.largestLossUsd, null);
    assert.equal(stats.maxDrawdownUsd, 0);
    assert.equal(stats.currentStreakType, "win");
    assert.equal(stats.currentStreakCount, 2);
    assert.equal(stats.maxWinStreak, 2);
  });

  it("handles all losses cleanly", () => {
    const trades: ClosedDashboardTrade[] = [
      makeTrade({ id: "t1", close_time: "2026-11-01T10:00:00Z", pnl_usd: -50, risk_usd: 50, r_multiple: -1 }) as ClosedDashboardTrade,
      makeTrade({ id: "t2", close_time: "2026-11-02T10:00:00Z", pnl_usd: -75, risk_usd: 50, r_multiple: -1.5 }) as ClosedDashboardTrade,
    ];
    const stats = summarizeDashboardStats(trades, {
      startingBalance: 1000,
      breakevenThresholdUsd: 0.5,
    });
    assert.equal(stats.wins, 0);
    assert.equal(stats.losses, 2);
    assert.equal(stats.winRatePercent, 0);
    assert.equal(stats.profitFactor, 0);
    assert.equal(stats.averageWinUsd, null);
    assert.equal(stats.largestWinUsd, null);
    assert.equal(stats.averageLossUsd, -62.5);
    assert.equal(stats.largestLossUsd, -75);
    assert.equal(stats.maxDrawdownUsd, 125);
    assert.equal(stats.maxDrawdownPercent, 12.5);
    assert.equal(stats.currentStreakType, "loss");
    assert.equal(stats.currentStreakCount, 2);
  });

  it("excludes breakeven trades within threshold from win rate while counting them, and handles all-breakeven division by zero", () => {
    assert.equal(classifyTradeOutcome(0.4, 0.5), "breakeven");
    assert.equal(classifyTradeOutcome(-0.5, 0.5), "breakeven");
    assert.equal(classifyTradeOutcome(0.51, 0.5), "win");

    const mixed: ClosedDashboardTrade[] = [
      makeTrade({ id: "t1", close_time: "2026-11-01T10:00:00Z", pnl_usd: 100, risk_usd: 50, r_multiple: 2 }) as ClosedDashboardTrade,
      makeTrade({ id: "t2", close_time: "2026-11-02T10:00:00Z", pnl_usd: 0.25, risk_usd: null, r_multiple: null }) as ClosedDashboardTrade,
      makeTrade({ id: "t3", close_time: "2026-11-03T10:00:00Z", pnl_usd: -50, risk_usd: 50, r_multiple: -1 }) as ClosedDashboardTrade,
    ];
    const mixedStats = summarizeDashboardStats(mixed, {
      startingBalance: 1000,
      breakevenThresholdUsd: 0.5,
    });
    assert.equal(mixedStats.closedCount, 3);
    assert.equal(mixedStats.wins, 1);
    assert.equal(mixedStats.losses, 1);
    assert.equal(mixedStats.breakevens, 1);
    // Win rate = 1 / (1 + 1) = 50%, NOT 1/3
    assert.equal(mixedStats.winRatePercent, 50);
    // Average R ignores t2 (no risk_usd): (2 + -1) / 2 = 0.5R
    assert.equal(mixedStats.averageR, 0.5);
    assert.equal(mixedStats.rSampleCount, 2);

    const allBe: ClosedDashboardTrade[] = [
      makeTrade({ id: "be1", close_time: "2026-11-01T10:00:00Z", pnl_usd: 0, risk_usd: 50, r_multiple: 0 }) as ClosedDashboardTrade,
    ];
    const allBeStats = summarizeDashboardStats(allBe, {
      startingBalance: 1000,
      breakevenThresholdUsd: 0.5,
    });
    assert.equal(allBeStats.breakevens, 1);
    assert.equal(allBeStats.winRatePercent, null);
    assert.equal(allBeStats.profitFactor, null);
    assert.equal(allBeStats.expectancyUsd, 0);
    assert.equal(allBeStats.expectancyR, 0);
  });

  it("ignores open trades, honors includeSample filter, and builds equity curve + calendar + breakdowns", () => {
    const raw: DashboardTradeInput[] = [
      makeTrade({
        id: "open1",
        close_time: null,
        pnl_usd: null,
      }),
      makeTrade({
        id: "sample1",
        is_sample: true,
        close_time: "2026-11-05T10:00:00Z",
        pnl_usd: 500,
      }),
      makeTrade({
        id: "c1",
        close_time: "2026-11-02T10:00:00Z",
        pnl_usd: 100,
        risk_usd: 50,
        r_multiple: 2,
        entry_type: "FVG",
        session: "London",
      }),
      makeTrade({
        id: "c2",
        close_time: "2026-11-02T22:30:00Z", // 2026-11-03 01:30 in Africa/Nairobi!
        pnl_usd: -50,
        risk_usd: 50,
        r_multiple: -1,
        direction: "sell",
        entry_type: null,
        session: null,
      }),
      makeTrade({
        id: "c3",
        close_time: "2026-11-04T10:00:00Z",
        pnl_usd: 0,
        risk_usd: 50,
        r_multiple: 0,
        entry_type: "Order Block",
        session: "New York",
      }),
    ];

    const { inRange } = filterDashboardTrades(raw, {
      includeSample: false,
      timezone: "Africa/Nairobi",
    });
    assert.equal(inRange.length, 3);

    const curve = buildEquityCurve(inRange, {
      startingBalance: 1000,
      timezone: "Africa/Nairobi",
    });
    assert.equal(curve.length, 3);
    assert.equal(curve[0].balanceUsd, 1100);
    assert.equal(curve[1].dateKey, "2026-11-03"); // shifted from Nov 2 22:30Z to Nov 3 EAT
    assert.equal(curve[1].balanceUsd, 1050);
    assert.equal(curve[1].drawdownUsd, 50);
    assert.equal(curve[2].cumulativeR, 1);

    const dailyMap = buildDailyPnlMap(inRange, { timezone: "Africa/Nairobi" });
    const cal = buildMonthCalendarGrid({
      year: 2026,
      month: 11,
      dailyMap,
      todayKey: "2026-11-03",
    });
    assert.equal(cal.summary.netPnlUsd, 50);
    assert.equal(cal.summary.greenDays, 1);
    assert.equal(cal.summary.redDays, 1);
    assert.equal(cal.summary.zeroDays, 1);
    assert.deepEqual(cal.summary.bestDay, { dateKey: "2026-11-02", netPnlUsd: 100 });
    assert.deepEqual(cal.summary.worstDay, { dateKey: "2026-11-03", netPnlUsd: -50 });
    // Nov 1, 2026 is Sunday (weeks[0]); Nov 2..8 is weeks[1]
    assert.equal(cal.weeks[1].weeklyNetPnlUsd, 50);

    const breakdowns = buildDashboardBreakdowns(inRange, 0.5);
    assert.equal(
      breakdowns.entryTypePie.find((x) => x.name === "Untagged")?.count,
      1
    );
    assert.equal(
      breakdowns.sessionPie.find((x) => x.name === "Untagged")?.count,
      1
    );
    assert.equal(
      breakdowns.pnlByEntryType.find((x) => x.entryType === "Untagged")?.netPnlUsd,
      -50
    );
  });
});

function makeAnalyticsTrade(
  overrides: Partial<AnalyticsTradeInput> & { id: string }
): ClosedAnalyticsTrade {
  return {
    symbol: "XAUUSD",
    direction: "buy",
    open_time: "2026-11-10T08:00:00Z",
    close_time: "2026-11-10T10:00:00Z",
    pnl_usd: 100,
    risk_usd: 50,
    r_multiple: 2,
    sl_pips: 50,
    tp_pips: 200,
    session: "London",
    htf_bias: "bullish",
    bias_flip_recent: false,
    entry_type: "FVG",
    zone_correct: true,
    liquidity_target: true,
    be_hit: false,
    partial_taken: false,
    reached_tp_after_exit: false,
    checklist_passed: true,
    followed_plan: true,
    is_sample: false,
    ...overrides,
  } as ClosedAnalyticsTrade;
}

describe("Phase 5: System edge analytics", () => {
  it("groups null fields under Untagged and compares bias flip and plan adherence", () => {
    const trades: ClosedAnalyticsTrade[] = [
      makeAnalyticsTrade({
        id: "a1",
        entry_type: "FVG",
        session: "London",
        htf_bias: "bullish",
        bias_flip_recent: false,
        followed_plan: true,
        pnl_usd: 150,
        risk_usd: 50,
        r_multiple: 3,
      }),
      makeAnalyticsTrade({
        id: "a2",
        entry_type: null,
        session: null,
        htf_bias: null,
        bias_flip_recent: true,
        followed_plan: false,
        checklist_passed: false,
        direction: "sell",
        pnl_usd: -50,
        risk_usd: 50,
        r_multiple: -1,
      }),
    ];

    const edge = buildEdgeAnalytics(trades, 0.5);
    assert.equal(edge.untaggedCount, 1);

    const fvg = edge.byEntryType.find((g) => g.key === "FVG");
    const untaggedSetup = edge.byEntryType.find((g) => g.key === "Untagged");
    assert.equal(fvg?.averageR, 3);
    assert.equal(fvg?.winRatePercent, 100);
    assert.equal(untaggedSetup?.averageR, -1);
    assert.equal(untaggedSetup?.winRatePercent, 0);

    const untaggedSession = edge.bySession.find((g) => g.key === "Untagged");
    assert.equal(untaggedSession?.count, 1);

    const untaggedBias = edge.byHtfBias.find((g) => g.key === "Untagged");
    assert.equal(untaggedBias?.count, 1);

    const flipYes = edge.byBiasFlip.find((g) => g.key === "Recent 4H Flip (<=3d)");
    const flipNo = edge.byBiasFlip.find((g) => g.key === "Established 4H Trend");
    assert.equal(flipYes?.netPnlUsd, -50);
    assert.equal(flipNo?.netPnlUsd, 150);

    const followed = edge.byFollowedPlan.find((g) => g.key === "Followed Plan");
    const broke = edge.byFollowedPlan.find((g) => g.key === "Broke Plan");
    assert.equal(followed?.averageR, 3);
    assert.equal(broke?.averageR, -1);
  });

  it("compares planned R:R vs achieved R and computes BE cost tracker", () => {
    const trades: ClosedAnalyticsTrade[] = [
      // Planned 4.00R (200/50), achieved 3.00R
      makeAnalyticsTrade({
        id: "r1",
        close_time: "2026-11-11T10:00:00Z",
        sl_pips: 50,
        tp_pips: 200,
        risk_usd: 50,
        pnl_usd: 150,
        r_multiple: 3,
      }),
      // BE hit ($0) when TP was 4.00R ($200) and price later reached TP
      makeAnalyticsTrade({
        id: "r2",
        close_time: "2026-11-12T10:00:00Z",
        sl_pips: 50,
        tp_pips: 200,
        risk_usd: 50,
        pnl_usd: 0,
        r_multiple: 0,
        be_hit: true,
        reached_tp_after_exit: true,
      }),
      // BE hit where price did NOT reach TP afterwards
      makeAnalyticsTrade({
        id: "r3",
        close_time: "2026-11-13T10:00:00Z",
        sl_pips: 50,
        tp_pips: 200,
        risk_usd: 50,
        pnl_usd: 0,
        r_multiple: 0,
        be_hit: true,
        reached_tp_after_exit: false,
      }),
    ];

    const rr = analyzePlannedVsAchievedRR(trades, "Africa/Nairobi");
    assert.equal(rr.count, 3);
    assert.equal(rr.avgPlannedRR, 4);
    assert.equal(rr.avgAchievedR, 1);
    assert.equal(rr.avgDiffR, -3);
    assert.equal(rr.capturePercent, 25);

    const be = analyzeBreakevenCost(trades, "Africa/Nairobi");
    assert.equal(be.totalBeHitCount, 2);
    assert.equal(be.reachedTpCount, 1);
    assert.equal(be.didNotReachTpCount, 1);
    assert.equal(be.reachedTpRatePercent, 50);
    assert.equal(be.actualNetPnlUsd, 0);
    assert.equal(be.estimatedFullTpPnlUsd, 200);
    assert.equal(be.missedPnlUsd, 200);
    assert.equal(be.missedR, 4);
  });

  it("builds timezone-aware day/hour heatmap and streak distributions cleanly", () => {
    const trades: ClosedAnalyticsTrade[] = [
      // 2026-11-01T22:00:00Z = Mon 2026-11-02 01:00 in Africa/Nairobi (UTC+3)
      makeAnalyticsTrade({
        id: "h1",
        open_time: "2026-11-01T22:00:00Z",
        close_time: "2026-11-02T01:00:00Z",
        pnl_usd: 100,
        risk_usd: 50,
        r_multiple: 2,
      }),
      makeAnalyticsTrade({
        id: "h2",
        open_time: "2026-11-02T06:00:00Z", // Mon 09:00 EAT
        close_time: "2026-11-02T08:00:00Z",
        pnl_usd: 50,
        risk_usd: 50,
        r_multiple: 1,
      }),
      makeAnalyticsTrade({
        id: "h3",
        open_time: "2026-11-03T06:00:00Z", // Tue 09:00 EAT
        close_time: "2026-11-03T08:00:00Z",
        pnl_usd: -50,
        risk_usd: 50,
        r_multiple: -1,
      }),
      makeAnalyticsTrade({
        id: "h4",
        open_time: "2026-11-04T06:00:00Z", // Wed 09:00 EAT
        close_time: "2026-11-04T08:00:00Z",
        pnl_usd: -50,
        risk_usd: 50,
        r_multiple: -1,
      }),
    ];

    const heatmap = buildTimeHeatmap(trades, {
      timezone: "Africa/Nairobi",
      timeSource: "open_time",
      breakevenThresholdUsd: 0.5,
    });
    const mon = heatmap.byWeekday[0];
    assert.equal(mon.label, "Mon");
    assert.equal(mon.count, 2);
    assert.equal(mon.netPnlUsd, 150);
    assert.equal(heatmap.matrix[0][1].count, 1); // Mon 01:00 EAT
    assert.equal(heatmap.byHour[9].count, 3); // 09:00 EAT across Mon/Tue/Wed

    const streaks = analyzeStreaks(trades, 0.5);
    assert.equal(streaks.currentStreakType, "loss");
    assert.equal(streaks.currentStreakCount, 2);
    assert.equal(streaks.maxWinStreak, 2);
    assert.equal(streaks.maxLossStreak, 2);
    assert.equal(streaks.bestWinStreakPnlUsd, 150);
    assert.equal(streaks.worstLossStreakPnlUsd, -100);
    assert.deepEqual(streaks.winStreakDistribution, [{ length: 2, frequency: 1 }]);
    assert.deepEqual(streaks.lossStreakDistribution, [{ length: 2, frequency: 1 }]);

    // Empty case safety
    const emptyStreaks = analyzeStreaks([], 0.5);
    assert.equal(emptyStreaks.currentStreakType, "none");
    assert.equal(emptyStreaks.avgWinStreakLength, null);
  });
});

function makePsychologyTrade(
  overrides: Partial<PsychologyTradeInput> & { id: string }
): ClosedPsychologyTrade {
  return {
    symbol: "XAUUSD",
    direction: "buy",
    open_time: "2026-11-10T08:00:00Z",
    close_time: "2026-11-10T10:00:00Z",
    pnl_usd: 100,
    risk_usd: 50,
    r_multiple: 2,
    session: "London",
    entry_type: "FVG",
    mental_state_before: 2,
    emotion_tags_before: ["calm"],
    emotion_tags_after: ["relieved"],
    mistake_tags: [],
    followed_plan: true,
    is_sample: false,
    ...overrides,
  } as ClosedPsychologyTrade;
}

describe("Phase 6: Psychology analytics, tilt & weaknesses", () => {
  it("analyzes emotions before entry and ranks mistake R-costs", () => {
    const trades: ClosedPsychologyTrade[] = [
      makePsychologyTrade({
        id: "p1",
        emotion_tags_before: ["calm", "confident"],
        mistake_tags: [],
        pnl_usd: 150,
        risk_usd: 50,
        r_multiple: 3,
      }),
      makePsychologyTrade({
        id: "p2",
        emotion_tags_before: ["impatient", "FOMO"],
        mistake_tags: ["early entry", "FOMO entry"],
        pnl_usd: -50,
        risk_usd: 50,
        r_multiple: -1,
        followed_plan: false,
      }),
      makePsychologyTrade({
        id: "p3",
        emotion_tags_before: ["impatient"],
        mistake_tags: ["early entry"],
        pnl_usd: -50,
        risk_usd: 50,
        r_multiple: -1,
        followed_plan: false,
      }),
    ];

    const emotions = analyzeEmotionsBefore(trades, 0.5);
    const calm = emotions.find((e) => e.key === "calm");
    const impatient = emotions.find((e) => e.key === "impatient");
    assert.equal(calm?.winRatePercent, 100);
    assert.equal(calm?.averageR, 3);
    assert.equal(impatient?.count, 2);
    assert.equal(impatient?.winRatePercent, 0);
    assert.equal(impatient?.averageR, -1);

    const mistakes = analyzeMistakeCosts(trades, 0.5);
    assert.equal(mistakes.cleanTradesCount, 1);
    assert.equal(mistakes.mistakeTradesCount, 2);
    assert.equal(mistakes.byMistake[0].key, "early entry");
    assert.equal(mistakes.byMistake[0].totalR, -2);
    assert.equal(mistakes.byMistake[0].netPnlUsd, -100);
    assert.equal(mistakes.byMistake[1].key, "FOMO entry");
    assert.equal(mistakes.byMistake[1].totalR, -1);
  });

  it("detects post-loss tilt, mental state trend, and weakness occurrence counts", () => {
    const trades: ClosedPsychologyTrade[] = [
      makePsychologyTrade({
        id: "l1",
        close_time: "2026-11-24T10:00:00Z",
        pnl_usd: -50,
        risk_usd: 50,
        r_multiple: -1,
        mental_state_before: 2,
        mistake_tags: [],
      }),
      makePsychologyTrade({
        id: "l2",
        close_time: "2026-11-25T10:00:00Z", // after 1 loss
        pnl_usd: -50,
        risk_usd: 50,
        r_multiple: -1,
        mental_state_before: 4,
        mistake_tags: ["early entry"],
        followed_plan: false,
      }),
      makePsychologyTrade({
        id: "l3",
        close_time: "2026-11-29T10:00:00Z", // after 2 consecutive losses!
        pnl_usd: -50,
        risk_usd: 50,
        r_multiple: -1,
        mental_state_before: 5,
        mistake_tags: ["revenge trade", "early entry"],
        followed_plan: false,
      }),
      makePsychologyTrade({
        id: "w1",
        close_time: "2026-11-30T10:00:00Z", // after 3 losses -> reset on win
        pnl_usd: 150,
        risk_usd: 50,
        r_multiple: 3,
        mental_state_before: 1,
        mistake_tags: [],
        followed_plan: true,
      }),
    ];

    const afterLoss = analyzeAfterConsecutiveLosses(trades, {
      breakevenThresholdUsd: 0.5,
    });
    assert.equal(afterLoss[0].count, 1); // l1 (0 prior losses)
    assert.equal(afterLoss[1].count, 1); // l2 (1 prior loss)
    assert.equal(afterLoss[1].mistakeRatePercent, 100);
    assert.equal(afterLoss[2].count, 2); // l3 & w1 (2+ prior losses)
    assert.equal(afterLoss[2].brokePlanCount, 1);

    const ms = analyzeMentalState(trades, {
      timezone: "Africa/Nairobi",
      breakevenThresholdUsd: 0.5,
    });
    assert.equal(ms.trend.length, 4);
    assert.equal(ms.avgMentalState, 3);
    assert.equal(ms.calmWinRatePercent, 50); // l1 (-50, level 2) & w1 (+150, level 1)
    assert.equal(ms.stressedWinRatePercent, 0); // l2 (4) & l3 (5)

    const now = new Date("2026-12-01T12:00:00Z");
    const occ = countMistakeOccurrences({
      trades,
      mistakeTag: "Early Entry",
      timezone: "Africa/Nairobi",
      now,
    });
    assert.equal(occ.last7DaysCount, 2); // Nov 25 & Nov 29 within Nov 25..Dec 1
    assert.equal(occ.last30DaysCount, 2);
    assert.equal(occ.allTimeCount, 2);
    assert.equal(occ.totalR, -2);

    const series = buildWeeklyMistakeSeries({
      trades,
      linkedMistakeTags: ["early entry"],
      timezone: "Africa/Nairobi",
      weeksCount: 4,
      now,
    });
    assert.equal(series.length, 4);
    // Nov 23..29 week has l2 (1 early entry) + l3 (revenge trade + early entry = 2 total, 1 linked)
    const nov23Week = series.find((w) => w.weekStartKey === "2026-11-23");
    assert.equal(nov23Week?.totalCount, 3);
    assert.equal(nov23Week?.linkedCount, 2);
  });
});

function makeReviewTrade(
  overrides: Partial<ReviewTradeInput> & { id: string }
): ReviewTradeInput {
  return {
    symbol: "XAUUSD",
    direction: "buy",
    open_time: "2026-12-15T07:00:00Z",
    close_time: "2026-12-15T09:00:00Z",
    pnl_usd: 50,
    risk_usd: 25,
    r_multiple: 2,
    session: "London",
    entry_type: "FVG",
    checklist_passed: true,
    followed_plan: true,
    emotion_tags_before: ["calm"],
    emotion_tags_after: ["relieved"],
    mistake_tags: [],
    is_sample: false,
    ...overrides,
  };
}

describe("Phase 7: Guardrails, cooldown & weekly review summary", () => {
  it("detects 2+ consecutive losses cooldown and daily guardrail breaches", () => {
    const now = new Date("2026-12-17T11:00:00Z"); // 14:00 Africa/Nairobi
    const trades: DashboardTradeInput[] = [
      makeTrade({
        id: "g1",
        open_time: "2026-12-16T08:00:00Z",
        close_time: "2026-12-16T10:00:00Z",
        pnl_usd: 80,
        risk_usd: 40,
        r_multiple: 2,
      }),
      makeTrade({
        id: "g2",
        open_time: "2026-12-17T06:00:00Z",
        close_time: "2026-12-17T07:30:00Z",
        pnl_usd: -60,
        risk_usd: 60, // breaches maxRiskPerTradeUsd = 50
        r_multiple: -1,
      }),
      makeTrade({
        id: "g3",
        open_time: "2026-12-17T08:00:00Z",
        close_time: "2026-12-17T09:00:00Z",
        pnl_usd: -50, // today's closed loss = -110 -> breaches 100 daily loss
        risk_usd: 50,
        r_multiple: -1,
      }),
      makeTrade({
        id: "g4",
        open_time: "2026-12-17T09:30:00Z",
        close_time: null, // open trade today counts toward trades/day!
        pnl_usd: null,
        risk_usd: 30,
      }),
      makeTrade({
        id: "g5",
        open_time: "2026-12-17T10:00:00Z",
        close_time: null, // 4th trade today -> breaches maxTradesPerDay = 3
        pnl_usd: null,
        risk_usd: 30,
      }),
      makeTrade({
        id: "sample_ignored",
        open_time: "2026-12-17T10:15:00Z",
        close_time: "2026-12-17T10:30:00Z",
        pnl_usd: 500, // should NOT break real loss streak when includeSample=false
        risk_usd: 20,
        is_sample: true,
      }),
    ];

    const evalRes = evaluateAccountGuardrails(trades, {
      timezone: "Africa/Nairobi",
      breakevenThresholdUsd: 0.5,
      maxRiskPerTradeUsd: 50,
      maxDailyLossUsd: 100,
      maxTradesPerDay: 3,
      includeSample: false,
      now,
    });

    assert.equal(evalRes.currentConsecutiveLosses, 2);
    assert.equal(evalRes.cooldownActive, true);
    assert.equal(evalRes.todayTradeCount, 4);
    assert.equal(evalRes.todayClosedPnlUsd, -110);
    assert.equal(evalRes.todayLossUsd, 110);
    assert.equal(evalRes.riskPerTradeBreached, true);
    assert.equal(evalRes.dailyLossBreached, true);
    assert.equal(evalRes.tradesPerDayBreached, true);
    assert.equal(evalRes.anyBreach, true);
    assert.equal(evalRes.breachMessages.length, 3);
  });

  it("summarizes weekly review metrics, top 3 mistakes, loss emotions, and best/worst days", () => {
    const bounds = getWeekBoundsForDateKey("2026-12-17");
    assert.deepEqual(bounds, {
      weekStartKey: "2026-12-14",
      weekEndKey: "2026-12-20",
    });
    assert.equal(shiftDateKey(bounds.weekStartKey, -7), "2026-12-07");

    const trades: ReviewTradeInput[] = [
      makeReviewTrade({
        id: "w1",
        close_time: "2026-12-14T10:00:00Z",
        pnl_usd: 100,
        risk_usd: 25,
        r_multiple: 4,
        followed_plan: true,
        checklist_passed: true,
        emotion_tags_before: ["calm"],
        mistake_tags: [],
      }),
      makeReviewTrade({
        id: "w2",
        close_time: "2026-12-15T10:00:00Z",
        pnl_usd: -25,
        risk_usd: 25,
        r_multiple: -1,
        followed_plan: false,
        checklist_passed: false,
        emotion_tags_before: ["impatient", "FOMO"],
        mistake_tags: ["early entry", "FOMO entry"],
      }),
      makeReviewTrade({
        id: "w3",
        close_time: "2026-12-15T14:00:00Z",
        pnl_usd: -35,
        risk_usd: 35,
        r_multiple: -1,
        followed_plan: false,
        checklist_passed: false,
        emotion_tags_before: ["impatient"],
        mistake_tags: ["early entry", "revenge trade"],
      }),
      makeReviewTrade({
        id: "w4",
        close_time: "2026-12-16T10:00:00Z",
        pnl_usd: 0.2,
        risk_usd: 25,
        r_multiple: 0.008,
        followed_plan: true,
        checklist_passed: true,
        emotion_tags_before: ["calm"],
        mistake_tags: ["closed too early"],
      }),
      makeReviewTrade({
        id: "w5",
        close_time: "2026-12-16T14:00:00Z",
        pnl_usd: -10,
        risk_usd: 25,
        r_multiple: -0.4,
        followed_plan: true,
        checklist_passed: true,
        emotion_tags_before: ["anxious"],
        mistake_tags: ["moved SL"],
      }),
      // Out of week trade (should be ignored)
      makeReviewTrade({
        id: "outside",
        close_time: "2026-12-12T10:00:00Z",
        pnl_usd: 500,
      }),
    ];

    const summary = buildWeeklyReviewSummary(trades, {
      weekStartKey: bounds.weekStartKey,
      weekEndKey: bounds.weekEndKey,
      timezone: "Africa/Nairobi",
      breakevenThresholdUsd: 0.5,
    });

    assert.equal(summary.totalTrades, 5);
    assert.equal(summary.wins, 1);
    assert.equal(summary.losses, 3);
    assert.equal(summary.breakevens, 1);
    assert.equal(summary.netPnlUsd, 30.2);
    assert.equal(summary.followedPlanCount, 3);
    assert.equal(summary.followedPlanPercent, 60);
    assert.equal(summary.topMistakes.length, 3);
    assert.equal(summary.topMistakes[0].tag, "early entry");
    assert.equal(summary.topMistakes[0].count, 2);
    assert.equal(summary.lossLinkedEmotions[0].tag, "impatient");
    assert.equal(summary.lossLinkedEmotions[0].lossCount, 2);
    assert.deepEqual(summary.bestDay, {
      dateKey: "2026-12-14",
      netPnlUsd: 100,
      tradeCount: 1,
    });
    assert.deepEqual(summary.worstDay, {
      dateKey: "2026-12-15",
      netPnlUsd: -60,
      tradeCount: 2,
    });
  });
});

describe("Phase 8: Exness CSV import and backup export", () => {
  it("parses CSV/semicolon exports, detects Exness headers, and handles non-trade rows", async () => {
    const csv = [
      "Ticket;Open Time;Type;Volume;Symbol;Open Price;S/L;T/P;Close Time;Close Price;Commission;Swap;Profit;Comment",
      "1048291;2026.12.01 10:00:00;buy;0.02;XAUUSDm;2650.00;2645.00;2670.00;2026.12.01 13:00:00;2670.00;-0.30;-0.20;40.50;London FVG",
      "1048292;2026.12.01 14:00:00;sell;0.05;EURUSD;1.0850;0;0;2026.12.01 15:00:00;1.0860;0;0;-50.00;",
      "1048293;2026.12.01 16:00:00;balance;0;;0;0;0;2026.12.01 16:00:00;0;0;0;500.00;Deposit",
    ].join("\n");

    const table = parseCsvText(csv);
    assert.equal(table.delimiter, ";");
    assert.equal(table.rows.length, 3);

    const mapping = autoDetectExnessMapping(table.headers);
    assert.equal(mapping.symbol, "Symbol");
    assert.equal(mapping.direction, "Type");
    assert.equal(mapping.lot_size, "Volume");
    assert.equal(mapping.stop_loss, "S/L");
    assert.equal(mapping.profit, "Profit");

    const candidates = await buildCsvImportCandidates({
      table,
      mapping,
      userId: "user-1",
      accountId: "acc-1",
      pipSizeMap: { XAUUSD: 0.1, EURUSD: 0.0001 },
      csvTimezone: "UTC",
      stripExnessSuffix: true,
    });

    assert.equal(candidates.length, 3);
    assert.equal(candidates[0].status, "ready");
    assert.equal(candidates[0].trade?.symbol, "XAUUSD");
    assert.equal(candidates[0].trade?.direction, "buy");
    assert.equal(candidates[0].trade?.pnl_usd, 40);
    assert.equal(candidates[0].trade?.sl_pips, 50);
    assert.equal(candidates[0].trade?.risk_usd, 10);
    assert.equal(candidates[0].trade?.r_multiple, 4);
    assert.equal(candidates[0].trade?.session, null);
    assert.equal(candidates[0].trade?.htf_bias, null);
    assert.equal(candidates[0].trade?.entry_type, null);
    assert.ok(candidates[0].importHash?.startsWith("exness_v1:"));

    assert.equal(candidates[1].status, "ready");
    assert.equal(candidates[1].trade?.stop_loss, null);
    assert.equal(candidates[1].trade?.risk_usd, null);

    assert.equal(candidates[2].status, "skipped");

    const reRun = await buildCsvImportCandidates({
      table,
      mapping,
      userId: "user-1",
      accountId: "acc-1",
      pipSizeMap: { XAUUSD: 0.1, EURUSD: 0.0001 },
      csvTimezone: "UTC",
      stripExnessSuffix: true,
    });
    assert.equal(reRun[0].importHash, candidates[0].importHash);
  });

  it("normalizes symbols and converts local CSV timestamps accurately", () => {
    assert.equal(normalizeImportedSymbol("XAUUSDm", true), "XAUUSD");
    assert.equal(normalizeImportedSymbol("XAUUSDm", false), "XAUUSDM");
    assert.equal(
      parseCsvTimestamp("2026.12.01 03:00:00", "Africa/Nairobi"),
      "2026-12-01T00:00:00.000Z"
    );
  });

  it("exports all trades into RFC-4180 CSV backup", () => {
    const accounts: AccountRow[] = [
      {
        id: "acc-1",
        user_id: "user-1",
        name: "Exness Demo",
        type: "demo",
        broker: "Exness",
        starting_balance: 500,
        currency: "USD",
        is_archived: false,
        created_at: "2026-12-01T00:00:00Z",
      },
    ];
    const trades: TradeRow[] = [
      {
        id: "t-1",
        user_id: "user-1",
        account_id: "acc-1",
        symbol: "XAUUSD",
        direction: "sell",
        lot_size: 0.02,
        open_time: "2026-12-01T08:00:00Z",
        close_time: "2026-12-01T10:00:00Z",
        entry_price: 2650,
        exit_price: 2630,
        stop_loss: 2655,
        take_profit: 2630,
        pnl_usd: 40,
        sl_pips: 50,
        tp_pips: 200,
        risk_usd: 10,
        r_multiple: 4,
        session: "London",
        htf_bias: "bearish",
        bias_flip_recent: false,
        entry_type: "FVG",
        zone_correct: true,
        liquidity_target: true,
        be_hit: false,
        partial_taken: true,
        reached_tp_after_exit: false,
        checklist_passed: true,
        checklist_items: { htf_bias_confirmed: true },
        followed_plan: true,
        mental_state_before: 2,
        emotion_tags_before: ["calm"],
        emotion_tags_after: ["relieved"],
        what_i_felt_during: null,
        mistake_tags: [],
        mistake_explanation: null,
        lesson_learned: "Wait for 15M mitigation, \"no\" rushing",
        notes: "Clean setup",
        is_sample: false,
        import_hash: null,
        created_at: "2026-12-01T08:00:00Z",
        updated_at: "2026-12-01T10:00:00Z",
      },
    ];

    const exported = exportTradesToCsv(trades, accounts);
    const parsedBack = parseCsvText(exported);
    assert.equal(parsedBack.rows.length, 1);
    assert.equal(parsedBack.rows[0][2], "Exness Demo");
    assert.equal(parsedBack.rows[0][4], "XAUUSD");
    assert.ok(exported.includes('""no"" rushing'));
  });
});

describe("Closed trade fallback when close_time is null", () => {
  it("includes closed trades (pnl_usd != null) without close_time using open_time, while excluding open trades", () => {
    const raw: DashboardTradeInput[] = [
      {
        id: "dec22_loss",
        symbol: "XAUUSD",
        direction: "sell",
        open_time: "2026-12-22T06:45:00Z", // 09:45 AM Africa/Nairobi
        close_time: null,
        pnl_usd: -81.09,
        risk_usd: 100.95,
        r_multiple: -0.8,
        session: "London",
        entry_type: "Other",
        is_sample: false,
      },
      {
        id: "dec22_win",
        symbol: "XAUUSD",
        direction: "sell",
        open_time: "2026-12-22T16:10:00Z", // 07:10 PM Africa/Nairobi
        close_time: null,
        pnl_usd: 43.7,
        risk_usd: 91.35,
        r_multiple: 0.48,
        session: "New York",
        entry_type: "Supply-Demand",
        is_sample: false,
      },
      {
        id: "still_open",
        symbol: "XAUUSD",
        direction: "buy",
        open_time: "2026-12-22T18:00:00Z",
        close_time: null,
        pnl_usd: null,
        risk_usd: 50,
        r_multiple: null,
        session: "New York",
        entry_type: "FVG",
        is_sample: false,
      },
    ];

    const normalized = normalizeClosedTrades(raw);
    assert.equal(normalized.length, 2);
    assert.equal(normalized[0].close_time, "2026-12-22T06:45:00Z");

    const filtered = filterDashboardTrades(raw, {
      includeSample: false,
      timezone: "Africa/Nairobi",
      startKey: "2026-12-22",
      endKey: "2026-12-22",
    });
    assert.equal(filtered.inRange.length, 2);

    const dailyMap = buildDailyPnlMap(filtered.inRange, {
      timezone: "Africa/Nairobi",
      breakevenThresholdUsd: 0.5,
    });
    const dec22 = dailyMap.get("2026-12-22");
    assert.ok(dec22);
    assert.equal(dec22.tradeCount, 2);
    assert.equal(dec22.netPnlUsd, -37.39);
    assert.equal(dec22.wins, 1);
    assert.equal(dec22.losses, 1);
  });
});

describe("Custom checklist confluences and custom entry types", () => {
  it("generates collision-free checklist keys and resolves custom labels", () => {
    const k1 = createChecklistItemKey("Liquidity Sweep Confirmed", ["htf_bias_confirmed"]);
    assert.equal(k1, "liquidity_sweep_confirmed");

    const k2 = createChecklistItemKey("Liquidity Sweep Confirmed!", [
      "htf_bias_confirmed",
      k1,
    ]);
    assert.equal(k2, "liquidity_sweep_confirmed_2");

    assert.equal(
      formatChecklistItemLabel(k1, [{ key: k1, label: "Liquidity Sweep Confirmed" }]),
      "Liquidity Sweep Confirmed"
    );
    assert.equal(
      formatChecklistItemLabel("smt_divergence"),
      "Smt Divergence"
    );
  });

  it("formats custom entry type pills and includes custom setups in breakdowns & edge analytics", () => {
    assert.equal(getEntryTypeShortLabel("FVG"), "FVG");
    assert.equal(getEntryTypeShortLabel("Liquidity Sweep"), "LS");
    assert.equal(getEntryTypeShortLabel("Inverse FVG Setup"), "IFS");
    assert.equal(getEntryTypeShortLabel("Sweep"), "SWEE");

    const trades: ClosedAnalyticsTrade[] = [
      {
        id: "cust1",
        symbol: "XAUUSD",
        direction: "buy",
        open_time: "2026-12-23T08:00:00Z",
        close_time: "2026-12-23T10:00:00Z",
        pnl_usd: 120,
        risk_usd: 40,
        r_multiple: 3,
        sl_pips: 40,
        tp_pips: 120,
        session: "London",
        htf_bias: "bullish",
        bias_flip_recent: false,
        entry_type: "Liquidity Sweep",
        zone_correct: true,
        liquidity_target: true,
        be_hit: false,
        partial_taken: false,
        reached_tp_after_exit: false,
        checklist_passed: true,
        followed_plan: true,
        is_sample: false,
      },
    ];

    const breakdowns = buildDashboardBreakdowns(trades, 0.5);
    assert.equal(breakdowns.entryTypePie[0].name, "Liquidity Sweep");
    assert.notEqual(breakdowns.entryTypePie[0].color, "#71717a");

    const edge = buildEdgeAnalytics(trades, 0.5);
    const customRow = edge.byEntryType.find((r) => r.key === "Liquidity Sweep");
    assert.ok(customRow);
    assert.equal(customRow.count, 1);
    assert.equal(customRow.averageR, 3);
  });
});
