import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateAccountBalance,
  calculateMaxDrawdown,
  calculatePips,
  calculatePlannedRR,
  calculatePositionSize,
  calculateRiskPercent,
  calculateRiskUsdFromLot,
  calculateRMultiple,
  getContractSize,
  getPipSize,
  getPipValueForLot,
  getPipValuePerLot,
  summarizePortfolio,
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
