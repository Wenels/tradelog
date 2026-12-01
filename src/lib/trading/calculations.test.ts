import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDailyPnlMap,
  buildDashboardBreakdowns,
  buildEquityCurve,
  buildMonthCalendarGrid,
  calculateAccountBalance,
  calculateMaxDrawdown,
  calculatePips,
  calculatePlannedRR,
  calculatePositionSize,
  calculateRiskPercent,
  calculateRiskUsdFromLot,
  calculateRMultiple,
  classifyTradeOutcome,
  filterDashboardTrades,
  formatDateKeyInTimezone,
  getContractSize,
  getDateRangeDateKeys,
  getPipSize,
  getPipValueForLot,
  getPipValuePerLot,
  getSupportedIanaTimezones,
  isValidIanaTimezone,
  summarizeDashboardStats,
  summarizePortfolio,
  type ClosedDashboardTrade,
  type DashboardTradeInput,
} from "./calculations.ts";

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
