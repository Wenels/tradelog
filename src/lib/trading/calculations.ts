import type {
  AccountRow,
  ChecklistItems,
  Direction,
  PipSizeMap,
  TradeInsert,
  TradeRow,
} from "@/types/database";

export type TradeMetricInput = {
  id?: string;
  open_time?: string;
  close_time?: string | null;
  pnl_usd: number | null;
  risk_usd?: number | null;
  r_multiple?: number | null;
};

export type PositionSizeInput = {
  accountBalance: number;
  riskPercent: number;
  symbol: string;
  pipSize: number;
  entryPrice?: number | null;
  stopLoss?: number | null;
  slPipsOverride?: number | null;
  contractSizeOverride?: number;
  lotStep?: number;
  minLot?: number;
  maxRiskPerTradeUsd?: number | null;
};

export type PositionSizeResult = {
  valid: boolean;
  error?: string;
  targetRiskUsd: number;
  slPips: number;
  pipSize: number;
  contractSize: number;
  pipValuePerStandardLot: number;
  rawLotSize: number;
  suggestedLotSize: number;
  pipValueAtSuggestedLot: number;
  actualRiskUsd: number;
  actualRiskPercent: number;
  belowMinLot: boolean;
  minLotRiskUsd: number;
  minLotRiskPercent: number;
  exceedsMaxRiskSetting: boolean;
  warnings: string[];
};

export type PortfolioSummary = {
  closedCount: number;
  openCount: number;
  wins: number;
  losses: number;
  breakevens: number;
  netPnlUsd: number;
  winRatePercent: number | null;
  profitFactor: number | null;
  averageR: number | null;
  expectancyR: number | null;
  expectancyUsd: number | null;
  maxDrawdownUsd: number;
  maxDrawdownPercent: number;
  currentConsecutiveLosses: number;
  maxWinStreak: number;
  maxLossStreak: number;
};

export const DEFAULT_PIP_SIZE_MAP: Record<string, number> = {
  XAUUSD: 0.1,
  EURUSD: 0.0001,
  GBPAUD: 0.0001,
};

export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function normalizeSymbol(symbol: string): string {
  return symbol.trim().toUpperCase();
}

export function getPipSize(
  symbol: string,
  pipSizeMap?: Record<string, number> | null
): number {
  const normalized = normalizeSymbol(symbol);
  if (!normalized) {
    return 0.0001;
  }

  if (pipSizeMap) {
    for (const [key, val] of Object.entries(pipSizeMap)) {
      if (normalizeSymbol(key) === normalized && Number.isFinite(val) && val > 0) {
        return val;
      }
    }
  }

  if (normalized in DEFAULT_PIP_SIZE_MAP) {
    return DEFAULT_PIP_SIZE_MAP[normalized];
  }
  if (normalized.startsWith("XAU")) {
    return 0.1;
  }
  if (normalized.endsWith("JPY")) {
    return 0.01;
  }
  return 0.0001;
}

export function getContractSize(symbol: string): number {
  const normalized = normalizeSymbol(symbol);
  if (normalized.startsWith("XAU") || normalized === "GOLD") {
    return 100;
  }
  if (normalized.startsWith("XAG") || normalized === "SILVER") {
    return 5000;
  }
  return 100000;
}

export function getPipValuePerLot(
  symbol: string,
  pipSize: number,
  contractSizeOverride?: number
): number {
  if (!Number.isFinite(pipSize) || pipSize <= 0) {
    return 0;
  }
  const contractSize = contractSizeOverride ?? getContractSize(symbol);
  if (!Number.isFinite(contractSize) || contractSize <= 0) {
    return 0;
  }
  return roundTo(pipSize * contractSize, 4);
}

export function getPipValueForLot(
  lotSize: number,
  symbol: string,
  pipSize: number,
  contractSizeOverride?: number
): number {
  if (!Number.isFinite(lotSize) || lotSize <= 0) {
    return 0;
  }
  return roundTo(
    lotSize * getPipValuePerLot(symbol, pipSize, contractSizeOverride),
    4
  );
}

export function calculatePips(
  priceA: number,
  priceB: number,
  pipSize: number
): number {
  if (
    !Number.isFinite(priceA) ||
    !Number.isFinite(priceB) ||
    !Number.isFinite(pipSize) ||
    pipSize <= 0
  ) {
    return 0;
  }
  return roundTo(Math.abs(priceA - priceB) / pipSize, 2);
}

export function calculateSlPips(
  entryPrice: number | null | undefined,
  stopLoss: number | null | undefined,
  pipSize: number
): number | null {
  if (
    entryPrice == null ||
    stopLoss == null ||
    !Number.isFinite(entryPrice) ||
    !Number.isFinite(stopLoss) ||
    pipSize <= 0
  ) {
    return null;
  }
  return calculatePips(entryPrice, stopLoss, pipSize);
}

export function calculateTpPips(
  entryPrice: number | null | undefined,
  takeProfit: number | null | undefined,
  pipSize: number
): number | null {
  if (
    entryPrice == null ||
    takeProfit == null ||
    !Number.isFinite(entryPrice) ||
    !Number.isFinite(takeProfit) ||
    pipSize <= 0
  ) {
    return null;
  }
  return calculatePips(takeProfit, entryPrice, pipSize);
}

export function calculateRiskUsdFromLot(params: {
  lotSize: number;
  slPips: number;
  symbol: string;
  pipSize: number;
  contractSizeOverride?: number;
}): number {
  const { lotSize, slPips, symbol, pipSize, contractSizeOverride } = params;
  if (
    !Number.isFinite(lotSize) ||
    !Number.isFinite(slPips) ||
    lotSize <= 0 ||
    slPips <= 0 ||
    pipSize <= 0
  ) {
    return 0;
  }
  const contractSize = contractSizeOverride ?? getContractSize(symbol);
  return roundTo(lotSize * slPips * pipSize * contractSize, 2);
}

/**
 * Estimates gross USD P&L from entry, exit, direction, and lot size for USD-quoted
 * instruments (e.g. XAUUSD, EURUSD, GBPUSD). Returns null for non-USD quote pairs
 * like GBPAUD where conversion depends on the live cross rate.
 */
export function calculateGrossPnlUsd(params: {
  symbol: string;
  direction: "buy" | "sell";
  lotSize: number | null | undefined;
  entryPrice: number | null | undefined;
  exitPrice: number | null | undefined;
  contractSizeOverride?: number;
}): number | null {
  const { symbol, direction, lotSize, entryPrice, exitPrice, contractSizeOverride } =
    params;
  const normalized = normalizeSymbol(symbol);
  if (!normalized.endsWith("USD") && normalized !== "GOLD" && normalized !== "SILVER") {
    return null;
  }
  if (
    lotSize == null ||
    entryPrice == null ||
    exitPrice == null ||
    !Number.isFinite(lotSize) ||
    !Number.isFinite(entryPrice) ||
    !Number.isFinite(exitPrice) ||
    lotSize <= 0 ||
    entryPrice <= 0 ||
    exitPrice <= 0
  ) {
    return null;
  }
  const contractSize = contractSizeOverride ?? getContractSize(normalized);
  const priceDiff =
    direction === "buy" ? exitPrice - entryPrice : entryPrice - exitPrice;
  return roundTo(priceDiff * lotSize * contractSize, 2);
}

export function calculateRMultiple(
  pnlUsd: number | null | undefined,
  riskUsd: number | null | undefined
): number | null {
  if (
    pnlUsd == null ||
    riskUsd == null ||
    !Number.isFinite(pnlUsd) ||
    !Number.isFinite(riskUsd) ||
    riskUsd <= 0
  ) {
    return null;
  }
  return roundTo(pnlUsd / riskUsd, 4);
}

export function calculateRiskPercent(
  riskUsd: number | null | undefined,
  accountBalance: number
): number | null {
  if (
    riskUsd == null ||
    !Number.isFinite(riskUsd) ||
    !Number.isFinite(accountBalance) ||
    accountBalance <= 0
  ) {
    return null;
  }
  return roundTo((riskUsd / accountBalance) * 100, 2);
}

export function calculatePlannedRR(
  slPips: number | null | undefined,
  tpPips: number | null | undefined
): number | null {
  if (
    slPips == null ||
    tpPips == null ||
    !Number.isFinite(slPips) ||
    !Number.isFinite(tpPips) ||
    slPips <= 0 ||
    tpPips <= 0
  ) {
    return null;
  }
  return roundTo(tpPips / slPips, 2);
}

export function calculatePositionSize(
  input: PositionSizeInput
): PositionSizeResult {
  const lotStep = input.lotStep ?? 0.01;
  const minLot = input.minLot ?? 0.01;
  const contractSize =
    input.contractSizeOverride ?? getContractSize(input.symbol);
  const pipSize = input.pipSize;
  const pipValuePerStandardLot = getPipValuePerLot(
    input.symbol,
    pipSize,
    contractSize
  );

  const emptyResult = (error: string): PositionSizeResult => ({
    valid: false,
    error,
    targetRiskUsd: 0,
    slPips: 0,
    pipSize,
    contractSize,
    pipValuePerStandardLot,
    rawLotSize: 0,
    suggestedLotSize: 0,
    pipValueAtSuggestedLot: 0,
    actualRiskUsd: 0,
    actualRiskPercent: 0,
    belowMinLot: false,
    minLotRiskUsd: 0,
    minLotRiskPercent: 0,
    exceedsMaxRiskSetting: false,
    warnings: [],
  });

  if (!Number.isFinite(input.accountBalance) || input.accountBalance <= 0) {
    return emptyResult("Account balance must be greater than 0.");
  }
  if (!Number.isFinite(input.riskPercent) || input.riskPercent <= 0) {
    return emptyResult("Risk % must be greater than 0.");
  }
  if (!Number.isFinite(pipSize) || pipSize <= 0) {
    return emptyResult("Pip size must be greater than 0.");
  }
  if (!Number.isFinite(lotStep) || lotStep <= 0) {
    return emptyResult("Lot step must be greater than 0.");
  }

  let slPips = 0;
  if (
    input.slPipsOverride != null &&
    Number.isFinite(input.slPipsOverride) &&
    input.slPipsOverride > 0
  ) {
    slPips = roundTo(input.slPipsOverride, 2);
  } else if (
    input.entryPrice != null &&
    input.stopLoss != null &&
    Number.isFinite(input.entryPrice) &&
    Number.isFinite(input.stopLoss)
  ) {
    slPips = calculatePips(input.entryPrice, input.stopLoss, pipSize);
  }

  if (slPips <= 0) {
    return emptyResult("Enter a valid Stop Loss price or SL distance in pips.");
  }

  const targetRiskUsd = roundTo(
    input.accountBalance * (input.riskPercent / 100),
    2
  );
  const rawLotSize = targetRiskUsd / (slPips * pipSize * contractSize);

  // Round DOWN to broker's lot step so actual risk never exceeds target risk.
  // Adding a tiny epsilon (1e-9) protects exact multiples like 0.10 / 0.01 = 9.999999999999998.
  const flooredSteps = Math.floor(rawLotSize / lotStep + 1e-9);
  const steppedLot = roundTo(flooredSteps * lotStep, 4);

  const minLotRiskUsd = calculateRiskUsdFromLot({
    lotSize: minLot,
    slPips,
    symbol: input.symbol,
    pipSize,
    contractSizeOverride: contractSize,
  });
  const minLotRiskPercent =
    calculateRiskPercent(minLotRiskUsd, input.accountBalance) ?? 0;

  const belowMinLot = rawLotSize < minLot || steppedLot < minLot;
  const suggestedLotSize = belowMinLot ? 0 : steppedLot;

  const pipValueAtSuggestedLot = getPipValueForLot(
    suggestedLotSize,
    input.symbol,
    pipSize,
    contractSize
  );
  const actualRiskUsd = calculateRiskUsdFromLot({
    lotSize: suggestedLotSize,
    slPips,
    symbol: input.symbol,
    pipSize,
    contractSizeOverride: contractSize,
  });
  const actualRiskPercent =
    calculateRiskPercent(actualRiskUsd, input.accountBalance) ?? 0;

  const warnings: string[] = [];
  if (belowMinLot) {
    warnings.push(
      `Minimum lot (${minLot.toFixed(2)}) risks $${minLotRiskUsd.toFixed(2)} (${minLotRiskPercent.toFixed(2)}%), which exceeds your ${input.riskPercent.toFixed(2)}% ($${targetRiskUsd.toFixed(2)}) target. Reduce SL distance or increase risk budget instead of rounding up.`
    );
  }

  const maxRiskSetting = input.maxRiskPerTradeUsd;
  const riskToCheck = belowMinLot ? minLotRiskUsd : actualRiskUsd;
  const exceedsMaxRiskSetting =
    maxRiskSetting != null &&
    Number.isFinite(maxRiskSetting) &&
    maxRiskSetting > 0 &&
    riskToCheck > maxRiskSetting;

  if (exceedsMaxRiskSetting && maxRiskSetting != null) {
    warnings.push(
      `Calculated risk ($${riskToCheck.toFixed(2)}) exceeds your max risk per trade guardrail ($${maxRiskSetting.toFixed(2)}).`
    );
  }

  return {
    valid: true,
    targetRiskUsd,
    slPips,
    pipSize,
    contractSize,
    pipValuePerStandardLot,
    rawLotSize: roundTo(rawLotSize, 4),
    suggestedLotSize,
    pipValueAtSuggestedLot,
    actualRiskUsd,
    actualRiskPercent,
    belowMinLot,
    minLotRiskUsd,
    minLotRiskPercent,
    exceedsMaxRiskSetting,
    warnings,
  };
}

export function calculateAccountBalance(
  startingBalance: number,
  trades: ReadonlyArray<{ pnl_usd: number | null }>
): number {
  const closedPnl = trades.reduce((sum, trade) => {
    if (trade.pnl_usd == null || !Number.isFinite(trade.pnl_usd)) {
      return sum;
    }
    return sum + trade.pnl_usd;
  }, 0);
  return roundTo(startingBalance + closedPnl, 2);
}

export function calculateBalanceBeforeEachTrade<
  T extends { id: string; open_time: string; pnl_usd: number | null },
>(startingBalance: number, trades: readonly T[]): Map<string, number> {
  const sorted = [...trades].sort(
    (a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime()
  );
  const balanceMap = new Map<string, number>();
  let runningBalance = startingBalance;

  for (const trade of sorted) {
    balanceMap.set(trade.id, roundTo(runningBalance, 2));
    if (trade.pnl_usd != null && Number.isFinite(trade.pnl_usd)) {
      runningBalance += trade.pnl_usd;
    }
  }

  return balanceMap;
}

export function calculateMaxDrawdown(
  trades: ReadonlyArray<{ open_time?: string; pnl_usd: number | null }>,
  startingBalance: number
): { maxDrawdownUsd: number; maxDrawdownPercent: number } {
  const closed = trades
    .filter((t) => t.pnl_usd != null && Number.isFinite(t.pnl_usd))
    .sort((a, b) => {
      const timeA = a.open_time ? new Date(a.open_time).getTime() : 0;
      const timeB = b.open_time ? new Date(b.open_time).getTime() : 0;
      return timeA - timeB;
    });

  let equity = startingBalance;
  let peak = startingBalance;
  let maxDrawdownUsd = 0;
  let maxDrawdownPercent = 0;

  for (const trade of closed) {
    equity += trade.pnl_usd ?? 0;
    if (equity > peak) {
      peak = equity;
    }
    const drawdownUsd = peak - equity;
    if (drawdownUsd > maxDrawdownUsd) {
      maxDrawdownUsd = drawdownUsd;
    }
    if (peak > 0) {
      const drawdownPct = (drawdownUsd / peak) * 100;
      if (drawdownPct > maxDrawdownPercent) {
        maxDrawdownPercent = drawdownPct;
      }
    }
  }

  return {
    maxDrawdownUsd: roundTo(maxDrawdownUsd, 2),
    maxDrawdownPercent: roundTo(maxDrawdownPercent, 2),
  };
}

export function summarizePortfolio(
  trades: readonly TradeMetricInput[],
  startingBalance: number
): PortfolioSummary {
  const sorted = [...trades].sort((a, b) => {
    const timeA = a.open_time ? new Date(a.open_time).getTime() : 0;
    const timeB = b.open_time ? new Date(b.open_time).getTime() : 0;
    return timeA - timeB;
  });

  const closedTrades = sorted.filter(
    (t) => t.pnl_usd != null && Number.isFinite(t.pnl_usd)
  );
  const openCount = sorted.length - closedTrades.length;

  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let netPnlUsd = 0;

  let maxWinStreak = 0;
  let maxLossStreak = 0;
  let runningWins = 0;
  let runningLosses = 0;

  const rValues: number[] = [];

  for (const trade of closedTrades) {
    const pnl = trade.pnl_usd ?? 0;
    netPnlUsd += pnl;

    if (pnl > 0) {
      wins += 1;
      grossProfit += pnl;
      runningWins += 1;
      runningLosses = 0;
      if (runningWins > maxWinStreak) {
        maxWinStreak = runningWins;
      }
    } else if (pnl < 0) {
      losses += 1;
      grossLoss += Math.abs(pnl);
      runningLosses += 1;
      runningWins = 0;
      if (runningLosses > maxLossStreak) {
        maxLossStreak = runningLosses;
      }
    } else {
      breakevens += 1;
      runningWins = 0;
      runningLosses = 0;
    }

    const r =
      trade.r_multiple != null && Number.isFinite(trade.r_multiple)
        ? trade.r_multiple
        : calculateRMultiple(trade.pnl_usd, trade.risk_usd);
    if (r != null) {
      rValues.push(r);
    }
  }

  const closedCount = closedTrades.length;
  const winRatePercent =
    closedCount > 0 ? roundTo((wins / closedCount) * 100, 1) : null;

  let profitFactor: number | null = null;
  if (closedCount > 0) {
    if (grossLoss > 0) {
      profitFactor = roundTo(grossProfit / grossLoss, 2);
    } else if (grossProfit > 0) {
      profitFactor = Infinity;
    } else {
      profitFactor = 0;
    }
  }

  const averageR =
    rValues.length > 0
      ? roundTo(rValues.reduce((sum, r) => sum + r, 0) / rValues.length, 2)
      : null;

  const expectancyR = averageR;
  const expectancyUsd =
    closedCount > 0 ? roundTo(netPnlUsd / closedCount, 2) : null;

  const { maxDrawdownUsd, maxDrawdownPercent } = calculateMaxDrawdown(
    closedTrades,
    startingBalance
  );

  return {
    closedCount,
    openCount,
    wins,
    losses,
    breakevens,
    netPnlUsd: roundTo(netPnlUsd, 2),
    winRatePercent,
    profitFactor,
    averageR,
    expectancyR,
    expectancyUsd,
    maxDrawdownUsd,
    maxDrawdownPercent,
    currentConsecutiveLosses: runningLosses,
    maxWinStreak,
    maxLossStreak,
  };
}

// ============================================================================
// Phase 4: Timezone, Date Ranges, Dashboard Stats, Equity Curve & Calendar
// ============================================================================

export const DEFAULT_APP_TIMEZONE = "Africa/Nairobi";
export const DEFAULT_BREAKEVEN_USD = 0.5;

export const DASHBOARD_TRADE_SELECT_COLS =
  "id, symbol, direction, open_time, close_time, pnl_usd, risk_usd, r_multiple, session, entry_type, is_sample";

export const ANALYTICS_TRADE_SELECT_COLS =
  "id, symbol, direction, open_time, close_time, pnl_usd, risk_usd, r_multiple, sl_pips, tp_pips, session, htf_bias, bias_flip_recent, entry_type, zone_correct, liquidity_target, be_hit, partial_taken, reached_tp_after_exit, checklist_passed, followed_plan, is_sample";

export type DateRangePreset =
  | "this_week"
  | "this_month"
  | "last_30_days"
  | "all_time"
  | "custom";

export type DashboardTradeInput = {
  id: string;
  symbol: string;
  direction: "buy" | "sell";
  open_time: string;
  close_time: string | null;
  pnl_usd: number | null;
  risk_usd: number | null;
  r_multiple: number | null;
  session: string | null;
  entry_type: string | null;
  is_sample: boolean;
};

export type ClosedDashboardTrade = DashboardTradeInput & {
  close_time: string;
  pnl_usd: number;
};

export type DashboardStats = {
  closedCount: number;
  wins: number;
  losses: number;
  breakevens: number;
  decisiveCount: number;
  netPnlUsd: number;
  netPnlPercentOfStarting: number | null;
  currentBalance: number;
  winRatePercent: number | null;
  grossProfitUsd: number;
  grossLossUsd: number;
  profitFactor: number | null;
  averageR: number | null;
  rSampleCount: number;
  expectancyR: number | null;
  expectancyUsd: number | null;
  averageWinUsd: number | null;
  averageLossUsd: number | null;
  largestWinUsd: number | null;
  largestLossUsd: number | null;
  maxDrawdownUsd: number;
  maxDrawdownPercent: number;
  currentStreakType: "win" | "loss" | "none";
  currentStreakCount: number;
  maxWinStreak: number;
  maxLossStreak: number;
};

export type EquityCurvePoint = {
  index: number;
  tradeId: string;
  symbol: string;
  direction: "buy" | "sell";
  closeTime: string;
  dateKey: string;
  dateLabel: string;
  pnlUsd: number;
  rMultiple: number | null;
  balanceUsd: number;
  cumulativeR: number;
  drawdownUsd: number;
  drawdownNegUsd: number;
  drawdownPercent: number;
};

export type DailyPnlSummary<T extends ClosedDashboardTrade = ClosedDashboardTrade> = {
  dateKey: string;
  netPnlUsd: number;
  tradeCount: number;
  wins: number;
  losses: number;
  breakevens: number;
  trades: T[];
};

export type CalendarDayCell<T extends ClosedDashboardTrade = ClosedDashboardTrade> = {
  dateKey: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  summary: DailyPnlSummary<T> | null;
};

export type CalendarWeekRow<T extends ClosedDashboardTrade = ClosedDashboardTrade> = {
  weekIndex: number;
  days: CalendarDayCell<T>[];
  weeklyNetPnlUsd: number;
  weeklyTradeCount: number;
};

export type MonthCalendarSummary = {
  year: number;
  month: number; // 1..12
  netPnlUsd: number;
  tradeCount: number;
  greenDays: number;
  redDays: number;
  zeroDays: number;
  bestDay: { dateKey: string; netPnlUsd: number } | null;
  worstDay: { dateKey: string; netPnlUsd: number } | null;
  maxAbsDailyPnlUsd: number;
};

export type MonthCalendarData<T extends ClosedDashboardTrade = ClosedDashboardTrade> = {
  weeks: CalendarWeekRow<T>[];
  summary: MonthCalendarSummary;
};

export type PieSliceItem = {
  name: string;
  count: number;
  percent: number;
  color: string;
};

export type EntryTypePnlBarItem = {
  entryType: string;
  netPnlUsd: number;
  count: number;
};

export type DashboardBreakdowns = {
  outcomePie: PieSliceItem[];
  entryTypePie: PieSliceItem[];
  directionPie: PieSliceItem[];
  sessionPie: PieSliceItem[];
  pnlByEntryType: EntryTypePnlBarItem[];
};

let cachedTimezoneList: string[] | null = null;
let cachedTimezoneSet: Set<string> | null = null;

/**
 * Returns the canonical list of supported IANA timezone names (always including "UTC").
 */
export function getSupportedIanaTimezones(): string[] {
  if (cachedTimezoneList) {
    return cachedTimezoneList;
  }
  const intlWithSupported = Intl as typeof Intl & {
    supportedValuesOf?: (key: string) => string[];
  };
  let zones: string[] = [];
  if (typeof intlWithSupported.supportedValuesOf === "function") {
    try {
      zones = intlWithSupported.supportedValuesOf("timeZone");
    } catch {
      zones = [];
    }
  }
  const unique = new Set<string>(["UTC", ...zones]);
  cachedTimezoneList = Array.from(unique).sort((a, b) => a.localeCompare(b));
  cachedTimezoneSet = new Set([...cachedTimezoneList, "Etc/UTC"]);
  return cachedTimezoneList;
}

/**
 * Validates that a string is a real canonical IANA timezone name (e.g. "Africa/Nairobi", "UTC").
 * Rejects fixed-offset strings like "UTC+3" or unknown names like "Mars/Olympus".
 */
export function isValidIanaTimezone(timezone: string): boolean {
  if (typeof timezone !== "string") {
    return false;
  }
  const trimmed = timezone.trim();
  if (!trimmed || trimmed !== timezone) {
    return false;
  }
  getSupportedIanaTimezones();
  if (cachedTimezoneSet && cachedTimezoneSet.size > 2) {
    if (!cachedTimezoneSet.has(trimmed)) {
      return false;
    }
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function resolveTimezone(timezone: string | null | undefined): string {
  if (timezone && isValidIanaTimezone(timezone)) {
    return timezone;
  }
  return DEFAULT_APP_TIMEZONE;
}

/**
 * Formats an ISO timestamp into "YYYY-MM-DD" in the given IANA timezone.
 */
export function formatDateKeyInTimezone(
  isoTimestamp: string,
  timezone: string
): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const tz = resolveTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (!year || !month || !day) {
    return "";
  }
  return `${year}-${month}-${day}`;
}

export function formatShortDateInTimezone(
  isoTimestamp: string,
  timezone: string
): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const tz = resolveTimezone(timezone);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "short",
    day: "numeric",
  }).format(date);
}

export function getTodayDateKeyInTimezone(
  timezone: string,
  now: Date = new Date()
): string {
  return formatDateKeyInTimezone(now.toISOString(), timezone);
}

function parseDateKey(dateKey: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatUtcCalendarKey(utcDate: Date): string {
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utcDate.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    return "";
  }
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays));
  return formatUtcCalendarKey(dt);
}

/**
 * Returns inclusive YYYY-MM-DD bounds in the user's local timezone for a date range preset.
 */
export function getDateRangeDateKeys(params: {
  preset: DateRangePreset;
  timezone: string;
  customStart?: string | null;
  customEnd?: string | null;
  now?: Date;
}): { startKey: string | null; endKey: string | null } {
  const { preset, timezone, customStart, customEnd, now = new Date() } = params;
  if (preset === "all_time") {
    return { startKey: null, endKey: null };
  }
  if (preset === "custom") {
    const s = customStart && parseDateKey(customStart) ? customStart.trim() : null;
    const e = customEnd && parseDateKey(customEnd) ? customEnd.trim() : null;
    return { startKey: s, endKey: e };
  }

  const todayKey = getTodayDateKeyInTimezone(timezone, now);
  const parsed = parseDateKey(todayKey);
  if (!parsed) {
    return { startKey: null, endKey: null };
  }

  if (preset === "last_30_days") {
    return {
      startKey: addDaysToDateKey(todayKey, -29),
      endKey: todayKey,
    };
  }

  if (preset === "this_month") {
    const startKey = `${parsed.year}-${String(parsed.month).padStart(2, "0")}-01`;
    const lastDay = new Date(Date.UTC(parsed.year, parsed.month, 0));
    return {
      startKey,
      endKey: formatUtcCalendarKey(lastDay),
    };
  }

  // this_week: Monday to Sunday containing todayKey
  const todayUtc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  const offsetFromMonday = (todayUtc.getUTCDay() + 6) % 7;
  const startKey = addDaysToDateKey(todayKey, -offsetFromMonday);
  const endKey = addDaysToDateKey(startKey, 6);
  return { startKey, endKey };
}

/**
 * Pads YYYY-MM-DD local bounds by +/- 1 day in UTC for Supabase range filtering
 * before exact local-timezone filtering runs.
 */
export function getUtcPaddedDateBounds(
  startKey: string | null,
  endKey: string | null
): { gteIso: string | null; lteIso: string | null } {
  let gteIso: string | null = null;
  let lteIso: string | null = null;
  if (startKey) {
    const startMs = Date.parse(`${startKey}T00:00:00Z`);
    if (!Number.isNaN(startMs)) {
      gteIso = new Date(startMs - 86_400_000).toISOString();
    }
  }
  if (endKey) {
    const endMs = Date.parse(`${endKey}T23:59:59Z`);
    if (!Number.isNaN(endMs)) {
      lteIso = new Date(endMs + 86_400_000).toISOString();
    }
  }
  return { gteIso, lteIso };
}

/**
 * Returns a valid close_time string, falling back to open_time if a closed trade
 * (pnl_usd != null) was saved without an explicit close timestamp.
 */
export function resolveEffectiveCloseTime(trade: {
  open_time: string;
  close_time: string | null;
}): string | null {
  if (
    trade.close_time != null &&
    trade.close_time.trim() !== "" &&
    !Number.isNaN(new Date(trade.close_time).getTime())
  ) {
    return trade.close_time;
  }
  if (
    trade.open_time &&
    trade.open_time.trim() !== "" &&
    !Number.isNaN(new Date(trade.open_time).getTime())
  ) {
    return trade.open_time;
  }
  return null;
}

/**
 * Returns true if the trade has valid realized P&L and a valid close (or fallback open) timestamp.
 */
export function isClosedDashboardTrade(
  trade: DashboardTradeInput
): trade is ClosedDashboardTrade {
  return (
    trade.pnl_usd != null &&
    Number.isFinite(trade.pnl_usd) &&
    resolveEffectiveCloseTime(trade) !== null
  );
}

/**
 * Maps any closed trade (pnl_usd != null) so close_time is always populated
 * (falling back to open_time when close_time is null). Open trades are omitted.
 */
export function normalizeClosedTrades<T extends DashboardTradeInput>(
  trades: readonly T[]
): Array<T & ClosedDashboardTrade> {
  const result: Array<T & ClosedDashboardTrade> = [];
  for (const t of trades) {
    if (t.pnl_usd == null || !Number.isFinite(t.pnl_usd)) continue;
    const effectiveClose = resolveEffectiveCloseTime(t);
    if (!effectiveClose) continue;
    result.push({
      ...t,
      close_time: effectiveClose,
      pnl_usd: t.pnl_usd,
    });
  }
  return result;
}

export function sortClosedTradesAscending<T extends ClosedDashboardTrade>(
  trades: readonly T[]
): T[] {
  return [...trades].sort((a, b) => {
    const closeDiff =
      new Date(a.close_time).getTime() - new Date(b.close_time).getTime();
    if (closeDiff !== 0) {
      return closeDiff;
    }
    const openDiff =
      new Date(a.open_time).getTime() - new Date(b.open_time).getTime();
    if (openDiff !== 0) {
      return openDiff;
    }
    return a.id.localeCompare(b.id);
  });
}

export function classifyTradeOutcome(
  pnlUsd: number,
  breakevenThresholdUsd: number = DEFAULT_BREAKEVEN_USD
): "win" | "loss" | "breakeven" {
  const threshold =
    Number.isFinite(breakevenThresholdUsd) && breakevenThresholdUsd >= 0
      ? breakevenThresholdUsd
      : DEFAULT_BREAKEVEN_USD;
  if (Math.abs(pnlUsd) <= threshold) {
    return "breakeven";
  }
  return pnlUsd > 0 ? "win" : "loss";
}

export function filterDashboardTrades<T extends DashboardTradeInput>(
  trades: readonly T[],
  options: {
    includeSample: boolean;
    symbol?: string | null;
    timezone: string;
    startKey?: string | null;
    endKey?: string | null;
  }
): {
  inRange: Array<T & ClosedDashboardTrade>;
  priorPnlUsd: number;
  allMatchingClosed: Array<T & ClosedDashboardTrade>;
} {
  const tz = resolveTimezone(options.timezone);
  const targetSymbol =
    options.symbol && options.symbol !== "ALL"
      ? normalizeSymbol(options.symbol)
      : null;

  const closedMatchingSymbolAndSample = sortClosedTradesAscending(
    normalizeClosedTrades(trades).filter((t) => {
      if (!options.includeSample && t.is_sample) {
        return false;
      }
      if (targetSymbol && normalizeSymbol(t.symbol) !== targetSymbol) {
        return false;
      }
      return true;
    })
  );

  let priorPnlUsd = 0;
  const inRange: Array<T & ClosedDashboardTrade> = [];

  for (const trade of closedMatchingSymbolAndSample) {
    const closeDateKey = formatDateKeyInTimezone(trade.close_time, tz);
    if (options.startKey && closeDateKey < options.startKey) {
      priorPnlUsd += trade.pnl_usd;
      continue;
    }
    if (options.endKey && closeDateKey > options.endKey) {
      continue;
    }
    inRange.push(trade);
  }

  return {
    inRange,
    priorPnlUsd: roundTo(priorPnlUsd, 2),
    allMatchingClosed: closedMatchingSymbolAndSample,
  };
}

/**
 * Computes all Phase 4 dashboard statistics over CLOSED trades.
 * - Excludes breakeven trades from win rate denominator while still reporting their count.
 * - Average R ignores trades without risk_usd (> 0).
 * - Safe against empty arrays, all-wins, all-losses, all-breakeven, and division by zero.
 */
export function summarizeDashboardStats(
  closedTrades: readonly ClosedDashboardTrade[],
  options: {
    startingBalance: number;
    equityStartBalance?: number;
    currentAccountBalance?: number;
    breakevenThresholdUsd?: number;
  }
): DashboardStats {
  const startingBalance = Number.isFinite(options.startingBalance)
    ? options.startingBalance
    : 0;
  const equityStartBalance =
    options.equityStartBalance != null && Number.isFinite(options.equityStartBalance)
      ? options.equityStartBalance
      : startingBalance;
  const threshold =
    options.breakevenThresholdUsd != null &&
    Number.isFinite(options.breakevenThresholdUsd) &&
    options.breakevenThresholdUsd >= 0
      ? options.breakevenThresholdUsd
      : DEFAULT_BREAKEVEN_USD;

  const ordered = sortClosedTradesAscending(closedTrades);

  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let winPnlSum = 0;
  let lossPnlSum = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let netPnlUsd = 0;
  let largestWinUsd: number | null = null;
  let largestLossUsd: number | null = null;

  let runningWins = 0;
  let runningLosses = 0;
  let maxWinStreak = 0;
  let maxLossStreak = 0;
  let currentStreakType: "win" | "loss" | "none" = "none";
  let currentStreakCount = 0;

  let equity = equityStartBalance;
  let peak = equityStartBalance;
  let maxDrawdownUsd = 0;
  let maxDrawdownPercent = 0;

  const allRValues: number[] = [];
  const winRValues: number[] = [];
  const lossRValues: number[] = [];

  for (const trade of ordered) {
    const pnl = trade.pnl_usd;
    netPnlUsd += pnl;

    if (pnl > 0) {
      grossProfit += pnl;
    } else if (pnl < 0) {
      grossLoss += Math.abs(pnl);
    }

    const outcome = classifyTradeOutcome(pnl, threshold);
    if (outcome === "win") {
      wins += 1;
      winPnlSum += pnl;
      if (largestWinUsd == null || pnl > largestWinUsd) {
        largestWinUsd = pnl;
      }
      runningWins += 1;
      runningLosses = 0;
      if (runningWins > maxWinStreak) {
        maxWinStreak = runningWins;
      }
      currentStreakType = "win";
      currentStreakCount = runningWins;
    } else if (outcome === "loss") {
      losses += 1;
      lossPnlSum += pnl;
      if (largestLossUsd == null || pnl < largestLossUsd) {
        largestLossUsd = pnl;
      }
      runningLosses += 1;
      runningWins = 0;
      if (runningLosses > maxLossStreak) {
        maxLossStreak = runningLosses;
      }
      currentStreakType = "loss";
      currentStreakCount = runningLosses;
    } else {
      breakevens += 1;
      runningWins = 0;
      runningLosses = 0;
      currentStreakType = "none";
      currentStreakCount = 0;
    }

    // Average R ignores trades without valid risk_usd (> 0)
    if (
      trade.risk_usd != null &&
      Number.isFinite(trade.risk_usd) &&
      trade.risk_usd > 0
    ) {
      const rVal =
        trade.r_multiple != null && Number.isFinite(trade.r_multiple)
          ? trade.r_multiple
          : calculateRMultiple(pnl, trade.risk_usd);
      if (rVal != null && Number.isFinite(rVal)) {
        allRValues.push(rVal);
        if (outcome === "win") {
          winRValues.push(rVal);
        } else if (outcome === "loss") {
          lossRValues.push(rVal);
        }
      }
    }

    // Equity curve & peak-to-trough drawdown
    equity += pnl;
    if (equity > peak) {
      peak = equity;
    }
    const ddUsd = Math.max(0, peak - equity);
    if (ddUsd > maxDrawdownUsd) {
      maxDrawdownUsd = ddUsd;
    }
    if (peak > 0) {
      const ddPct = (ddUsd / peak) * 100;
      if (ddPct > maxDrawdownPercent) {
        maxDrawdownPercent = ddPct;
      }
    }
  }

  const closedCount = ordered.length;
  const decisiveCount = wins + losses;
  const roundedNetPnl = roundTo(netPnlUsd, 2);
  const netPnlPercentOfStarting =
    startingBalance > 0 ? roundTo((roundedNetPnl / startingBalance) * 100, 2) : null;

  const currentBalance =
    options.currentAccountBalance != null &&
    Number.isFinite(options.currentAccountBalance)
      ? roundTo(options.currentAccountBalance, 2)
      : roundTo(equityStartBalance + roundedNetPnl, 2);

  const winRatePercent =
    decisiveCount > 0 ? roundTo((wins / decisiveCount) * 100, 1) : null;

  let profitFactor: number | null = null;
  if (closedCount > 0) {
    if (grossLoss > 0) {
      profitFactor = roundTo(grossProfit / grossLoss, 2);
    } else if (grossProfit > 0) {
      profitFactor = Infinity;
    }
  }

  const averageWinUsd = wins > 0 ? roundTo(winPnlSum / wins, 2) : null;
  const averageLossUsd = losses > 0 ? roundTo(lossPnlSum / losses, 2) : null;

  const averageR =
    allRValues.length > 0
      ? roundTo(
          allRValues.reduce((sum, val) => sum + val, 0) / allRValues.length,
          2
        )
      : null;

  // Expectancy ($) = (Win% * AvgWin) + (Loss% * AvgLoss), over decisive trades
  let expectancyUsd: number | null = null;
  if (decisiveCount > 0) {
    expectancyUsd = roundTo((winPnlSum + lossPnlSum) / decisiveCount, 2);
  } else if (closedCount > 0) {
    expectancyUsd = 0;
  }

  // Expectancy (R) = (WinR% * AvgWinR) + (LossR% * AvgLossR), over decisive trades with risk_usd
  let expectancyR: number | null = null;
  const decisiveRCount = winRValues.length + lossRValues.length;
  if (decisiveRCount > 0) {
    const winRSum = winRValues.reduce((s, v) => s + v, 0);
    const lossRSum = lossRValues.reduce((s, v) => s + v, 0);
    expectancyR = roundTo((winRSum + lossRSum) / decisiveRCount, 2);
  } else if (allRValues.length > 0) {
    expectancyR = 0;
  }

  return {
    closedCount,
    wins,
    losses,
    breakevens,
    decisiveCount,
    netPnlUsd: roundedNetPnl,
    netPnlPercentOfStarting,
    currentBalance,
    winRatePercent,
    grossProfitUsd: roundTo(grossProfit, 2),
    grossLossUsd: roundTo(grossLoss, 2),
    profitFactor,
    averageR,
    rSampleCount: allRValues.length,
    expectancyR,
    expectancyUsd,
    averageWinUsd,
    averageLossUsd,
    largestWinUsd: largestWinUsd != null ? roundTo(largestWinUsd, 2) : null,
    largestLossUsd: largestLossUsd != null ? roundTo(largestLossUsd, 2) : null,
    maxDrawdownUsd: roundTo(maxDrawdownUsd, 2),
    maxDrawdownPercent: roundTo(maxDrawdownPercent, 2),
    currentStreakType,
    currentStreakCount,
    maxWinStreak,
    maxLossStreak,
  };
}

/**
 * Builds the equity curve and drawdown series ordered by close_time.
 */
export function buildEquityCurve(
  closedTrades: readonly ClosedDashboardTrade[],
  options: {
    startingBalance: number;
    timezone: string;
  }
): EquityCurvePoint[] {
  const ordered = sortClosedTradesAscending(closedTrades);
  const tz = resolveTimezone(options.timezone);

  let balance = Number.isFinite(options.startingBalance) ? options.startingBalance : 0;
  let peak = balance;
  let cumulativeR = 0;

  return ordered.map((trade, idx) => {
    balance += trade.pnl_usd;
    if (balance > peak) {
      peak = balance;
    }
    const drawdownUsd = Math.max(0, peak - balance);
    const drawdownPercent = peak > 0 ? roundTo((drawdownUsd / peak) * 100, 2) : 0;

    let rVal: number | null = null;
    if (
      trade.risk_usd != null &&
      Number.isFinite(trade.risk_usd) &&
      trade.risk_usd > 0
    ) {
      rVal =
        trade.r_multiple != null && Number.isFinite(trade.r_multiple)
          ? roundTo(trade.r_multiple, 2)
          : calculateRMultiple(trade.pnl_usd, trade.risk_usd);
    }
    if (rVal != null) {
      cumulativeR += rVal;
    }

    return {
      index: idx + 1,
      tradeId: trade.id,
      symbol: trade.symbol,
      direction: trade.direction,
      closeTime: trade.close_time,
      dateKey: formatDateKeyInTimezone(trade.close_time, tz),
      dateLabel: formatShortDateInTimezone(trade.close_time, tz),
      pnlUsd: roundTo(trade.pnl_usd, 2),
      rMultiple: rVal,
      balanceUsd: roundTo(balance, 2),
      cumulativeR: roundTo(cumulativeR, 2),
      drawdownUsd: roundTo(drawdownUsd, 2),
      drawdownNegUsd: roundTo(-drawdownUsd, 2),
      drawdownPercent,
    };
  });
}

/**
 * Groups closed trades by their local close date (YYYY-MM-DD) in the given timezone.
 */
export function buildDailyPnlMap<T extends ClosedDashboardTrade>(
  closedTrades: readonly T[],
  options: {
    timezone: string;
    breakevenThresholdUsd?: number;
  }
): Map<string, DailyPnlSummary<T>> {
  const tz = resolveTimezone(options.timezone);
  const threshold = options.breakevenThresholdUsd ?? DEFAULT_BREAKEVEN_USD;
  const ordered = sortClosedTradesAscending(closedTrades);
  const map = new Map<string, DailyPnlSummary<T>>();

  for (const trade of ordered) {
    const dateKey = formatDateKeyInTimezone(trade.close_time, tz);
    if (!dateKey) {
      continue;
    }
    let entry = map.get(dateKey);
    if (!entry) {
      entry = {
        dateKey,
        netPnlUsd: 0,
        tradeCount: 0,
        wins: 0,
        losses: 0,
        breakevens: 0,
        trades: [],
      };
      map.set(dateKey, entry);
    }

    entry.netPnlUsd = roundTo(entry.netPnlUsd + trade.pnl_usd, 2);
    entry.tradeCount += 1;
    const outcome = classifyTradeOutcome(trade.pnl_usd, threshold);
    if (outcome === "win") entry.wins += 1;
    else if (outcome === "loss") entry.losses += 1;
    else entry.breakevens += 1;
    entry.trades.push(trade);
  }

  return map;
}

/**
 * Builds Monday-Sunday calendar weeks for a given year and 1-based month,
 * including weekly totals and monthly stats.
 */
export function buildMonthCalendarGrid<T extends ClosedDashboardTrade>(params: {
  year: number;
  month: number; // 1..12
  dailyMap: Map<string, DailyPnlSummary<T>>;
  todayKey?: string;
}): MonthCalendarData<T> {
  const { year, month, dailyMap, todayKey = "" } = params;
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const lastOfMonth = new Date(Date.UTC(year, month, 0));
  const daysInMonth = lastOfMonth.getUTCDate();

  // Monday = 0 .. Sunday = 6
  const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const endWeekday = (lastOfMonth.getUTCDay() + 6) % 7;
  const endOffset = 6 - endWeekday;

  const totalCells = startOffset + daysInMonth + endOffset;
  const weekCount = totalCells / 7;

  const weeks: CalendarWeekRow<T>[] = [];
  let monthNetPnlUsd = 0;
  let monthTradeCount = 0;
  let greenDays = 0;
  let redDays = 0;
  let zeroDays = 0;
  let bestDay: { dateKey: string; netPnlUsd: number } | null = null;
  let worstDay: { dateKey: string; netPnlUsd: number } | null = null;
  let maxAbsDailyPnlUsd = 0;

  for (let w = 0; w < weekCount; w++) {
    const days: CalendarDayCell<T>[] = [];
    let weeklyNetPnlUsd = 0;
    let weeklyTradeCount = 0;

    for (let d = 0; d < 7; d++) {
      const cellOffset = w * 7 + d - startOffset;
      const cellDate = new Date(Date.UTC(year, month - 1, 1 + cellOffset));
      const dateKey = formatUtcCalendarKey(cellDate);
      const inCurrentMonth =
        cellDate.getUTCFullYear() === year && cellDate.getUTCMonth() + 1 === month;
      const summary = dailyMap.get(dateKey) ?? null;

      days.push({
        dateKey,
        dayOfMonth: cellDate.getUTCDate(),
        inCurrentMonth,
        isToday: dateKey === todayKey,
        summary,
      });

      if (inCurrentMonth && summary && summary.tradeCount > 0) {
        weeklyNetPnlUsd = roundTo(weeklyNetPnlUsd + summary.netPnlUsd, 2);
        weeklyTradeCount += summary.tradeCount;

        monthNetPnlUsd = roundTo(monthNetPnlUsd + summary.netPnlUsd, 2);
        monthTradeCount += summary.tradeCount;

        if (summary.netPnlUsd > 0) {
          greenDays += 1;
        } else if (summary.netPnlUsd < 0) {
          redDays += 1;
        } else {
          zeroDays += 1;
        }

        const absVal = Math.abs(summary.netPnlUsd);
        if (absVal > maxAbsDailyPnlUsd) {
          maxAbsDailyPnlUsd = absVal;
        }

        if (bestDay == null || summary.netPnlUsd > bestDay.netPnlUsd) {
          bestDay = { dateKey, netPnlUsd: summary.netPnlUsd };
        }
        if (worstDay == null || summary.netPnlUsd < worstDay.netPnlUsd) {
          worstDay = { dateKey, netPnlUsd: summary.netPnlUsd };
        }
      }
    }

    weeks.push({
      weekIndex: w,
      days,
      weeklyNetPnlUsd,
      weeklyTradeCount,
    });
  }

  return {
    weeks,
    summary: {
      year,
      month,
      netPnlUsd: monthNetPnlUsd,
      tradeCount: monthTradeCount,
      greenDays,
      redDays,
      zeroDays,
      bestDay,
      worstDay,
      maxAbsDailyPnlUsd: roundTo(maxAbsDailyPnlUsd, 2),
    },
  };
}

const ENTRY_TYPE_ORDER = [
  "FVG",
  "Breaker Block",
  "Order Block",
  "Supply-Demand",
  "Other",
  "Untagged",
] as const;

const ENTRY_TYPE_COLORS: Record<string, string> = {
  FVG: "#10b981",
  "Breaker Block": "#38bdf8",
  "Order Block": "#a855f7",
  "Supply-Demand": "#f59e0b",
  Other: "#6366f1",
  Untagged: "#71717a",
};

const CUSTOM_SERIES_COLORS = [
  "#ec4899",
  "#14b8a6",
  "#f97316",
  "#84cc16",
  "#06b6d4",
  "#e879f9",
] as const;

const KNOWN_CHECKLIST_LABELS: Record<string, string> = {
  htf_bias_confirmed: "4H bias confirmed",
  m15_bos: "15M Break of Structure (BOS)",
  zone_premium_discount: "Zone in premium (sell) / discount (buy)",
  not_ranging: "Not a ranging market",
  sl_at_invalidation: "SL placed at structural invalidation",
};

/**
 * Generates a unique snake_case key for a user-defined checklist confluence.
 */
export function createChecklistItemKey(
  label: string,
  existingKeys: readonly string[]
): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const prefix = base || "confluence";
  const taken = new Set(existingKeys);
  if (!taken.has(prefix)) return prefix;
  let suffix = 2;
  while (taken.has(`${prefix}_${suffix}`)) {
    suffix += 1;
  }
  return `${prefix}_${suffix}`;
}

/**
 * Converts a stored checklist key back into a readable label when an item is
 * no longer in the active template (e.g., on older historical trades).
 */
export function formatChecklistItemLabel(
  key: string,
  configured: ReadonlyArray<{ key: string; label: string }> = []
): string {
  const match = configured.find((c) => c.key === key);
  if (match) return match.label;
  if (KNOWN_CHECKLIST_LABELS[key]) return KNOWN_CHECKLIST_LABELS[key];
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Produces a short badge abbreviation (2-4 chars) for any entry type name.
 */
export function getEntryTypeShortLabel(entryType: string): string {
  const fixed: Record<string, string> = {
    FVG: "FVG",
    "Breaker Block": "BB",
    "Order Block": "OB",
    "Supply-Demand": "SD",
    Other: "OTH",
  };
  if (fixed[entryType]) return fixed[entryType];
  const words = entryType
    .trim()
    .split(/[\s\-_/]+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0].toUpperCase())
      .join("");
  }
  return entryType.trim().slice(0, 4).toUpperCase();
}

const SESSION_ORDER = ["Asia", "London", "New York", "Untagged"] as const;

const SESSION_COLORS: Record<string, string> = {
  Asia: "#38bdf8",
  London: "#10b981",
  "New York": "#f59e0b",
  Untagged: "#71717a",
};

function buildCountSlices(
  counts: Map<string, number>,
  total: number,
  orderedKeys: readonly string[],
  colors: Record<string, string>
): PieSliceItem[] {
  if (total <= 0) {
    return [];
  }
  const items: PieSliceItem[] = [];
  for (const key of orderedKeys) {
    const count = counts.get(key) ?? 0;
    if (count > 0) {
      items.push({
        name: key,
        count,
        percent: roundTo((count / total) * 100, 1),
        color: colors[key] ?? "#71717a",
      });
    }
  }
  let extraColorIdx = 0;
  for (const [key, count] of counts.entries()) {
    if (!orderedKeys.includes(key) && count > 0) {
      const color =
        colors[key] ??
        CUSTOM_SERIES_COLORS[extraColorIdx % CUSTOM_SERIES_COLORS.length];
      extraColorIdx += 1;
      items.push({
        name: key,
        count,
        percent: roundTo((count / total) * 100, 1),
        color,
      });
    }
  }
  return items;
}

/**
 * Builds count-based pie slices and net P&L by entry type for Phase 4 charts.
 * Pie charts strictly use trade COUNTS, never negative P&L values.
 */
export function buildDashboardBreakdowns(
  closedTrades: readonly ClosedDashboardTrade[],
  breakevenThresholdUsd: number = DEFAULT_BREAKEVEN_USD
): DashboardBreakdowns {
  const total = closedTrades.length;
  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let buys = 0;
  let sells = 0;

  const entryCounts = new Map<string, number>();
  const entryPnl = new Map<string, number>();
  const sessionCounts = new Map<string, number>();

  for (const trade of closedTrades) {
    const outcome = classifyTradeOutcome(trade.pnl_usd, breakevenThresholdUsd);
    if (outcome === "win") wins += 1;
    else if (outcome === "loss") losses += 1;
    else breakevens += 1;

    if (trade.direction === "buy") buys += 1;
    else sells += 1;

    const entryKey = trade.entry_type && trade.entry_type.trim() ? trade.entry_type : "Untagged";
    entryCounts.set(entryKey, (entryCounts.get(entryKey) ?? 0) + 1);
    entryPnl.set(entryKey, roundTo((entryPnl.get(entryKey) ?? 0) + trade.pnl_usd, 2));

    const sessionKey = trade.session && trade.session.trim() ? trade.session : "Untagged";
    sessionCounts.set(sessionKey, (sessionCounts.get(sessionKey) ?? 0) + 1);
  }

  const outcomePie: PieSliceItem[] =
    total === 0
      ? []
      : [
          { name: "Wins", count: wins, percent: roundTo((wins / total) * 100, 1), color: "#10b981" },
          { name: "Losses", count: losses, percent: roundTo((losses / total) * 100, 1), color: "#f43f5e" },
          { name: "Breakeven", count: breakevens, percent: roundTo((breakevens / total) * 100, 1), color: "#71717a" },
        ].filter((s) => s.count > 0);

  const directionPie: PieSliceItem[] =
    total === 0
      ? []
      : [
          { name: "Buy", count: buys, percent: roundTo((buys / total) * 100, 1), color: "#10b981" },
          { name: "Sell", count: sells, percent: roundTo((sells / total) * 100, 1), color: "#f43f5e" },
        ].filter((s) => s.count > 0);

  const entryTypePie = buildCountSlices(
    entryCounts,
    total,
    ENTRY_TYPE_ORDER,
    ENTRY_TYPE_COLORS
  );

  const sessionPie = buildCountSlices(
    sessionCounts,
    total,
    SESSION_ORDER,
    SESSION_COLORS
  );

  const pnlByEntryType: EntryTypePnlBarItem[] = [];
  for (const key of ENTRY_TYPE_ORDER) {
    const count = entryCounts.get(key) ?? 0;
    if (count > 0) {
      pnlByEntryType.push({
        entryType: key,
        netPnlUsd: entryPnl.get(key) ?? 0,
        count,
      });
    }
  }
  for (const [key, count] of entryCounts.entries()) {
    if (!(ENTRY_TYPE_ORDER as readonly string[]).includes(key) && count > 0) {
      pnlByEntryType.push({
        entryType: key,
        netPnlUsd: entryPnl.get(key) ?? 0,
        count,
      });
    }
  }

  return {
    outcomePie,
    entryTypePie,
    directionPie,
    sessionPie,
    pnlByEntryType,
  };
}

// ============================================================================
// Phase 5: System Edge Analytics (Setup, Bias, R:R, BE Cost, Heatmap, Streaks)
// ============================================================================

export type AnalyticsTradeInput = DashboardTradeInput & {
  sl_pips: number | null;
  tp_pips: number | null;
  htf_bias: string | null;
  bias_flip_recent: boolean;
  zone_correct: boolean;
  liquidity_target: boolean;
  be_hit: boolean;
  partial_taken: boolean;
  reached_tp_after_exit: boolean;
  checklist_passed: boolean;
  followed_plan: boolean;
};

export type ClosedAnalyticsTrade = AnalyticsTradeInput & {
  close_time: string;
  pnl_usd: number;
};

export type GroupPerformanceMetrics = {
  key: string;
  label: string;
  count: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRatePercent: number | null;
  netPnlUsd: number;
  totalR: number;
  averageR: number | null;
  expectancyUsd: number | null;
  profitFactor: number | null;
  rSampleCount: number;
};

export type EdgeAnalyticsSummary = {
  byEntryType: GroupPerformanceMetrics[];
  bySession: GroupPerformanceMetrics[];
  byDirection: GroupPerformanceMetrics[];
  byHtfBias: GroupPerformanceMetrics[];
  byBiasFlip: GroupPerformanceMetrics[];
  byFollowedPlan: GroupPerformanceMetrics[];
  byChecklistPassed: GroupPerformanceMetrics[];
  byZoneCorrect: GroupPerformanceMetrics[];
  untaggedCount: number;
};

export type PlannedVsAchievedPoint = {
  id: string;
  symbol: string;
  direction: "buy" | "sell";
  entryType: string;
  dateKey: string;
  plannedRR: number;
  achievedR: number;
  pnlUsd: number;
};

export type PlannedVsAchievedSummary = {
  count: number;
  avgPlannedRR: number | null;
  avgAchievedR: number | null;
  avgDiffR: number | null;
  capturePercent: number | null;
  points: PlannedVsAchievedPoint[];
};

export type BreakevenCostTradeItem = {
  id: string;
  symbol: string;
  direction: "buy" | "sell";
  closeTime: string;
  dateKey: string;
  entryType: string;
  actualPnlUsd: number;
  actualR: number | null;
  plannedRR: number | null;
  estimatedFullTpUsd: number | null;
  missedUsd: number | null;
};

export type BreakevenCostSummary = {
  totalBeHitCount: number;
  reachedTpCount: number;
  didNotReachTpCount: number;
  reachedTpRatePercent: number | null;
  actualNetPnlUsd: number;
  actualTotalR: number;
  estimatedTradesCount: number;
  estimatedFullTpPnlUsd: number | null;
  estimatedFullTpR: number | null;
  missedPnlUsd: number | null;
  missedR: number | null;
  trades: BreakevenCostTradeItem[];
};

export type WeekdaySummary = {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  label: string;
  count: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRatePercent: number | null;
  netPnlUsd: number;
  averageR: number | null;
};

export type HourSummary = {
  hour: number; // 0..23
  label: string;
  count: number;
  wins: number;
  losses: number;
  netPnlUsd: number;
  averageR: number | null;
};

export type HeatmapCell = {
  dayIndex: number;
  hour: number;
  count: number;
  wins: number;
  losses: number;
  netPnlUsd: number;
  averageR: number | null;
};

export type TimeHeatmapData = {
  byWeekday: WeekdaySummary[];
  byHour: HourSummary[];
  matrix: HeatmapCell[][];
  maxAbsCellPnlUsd: number;
  maxAbsWeekdayPnlUsd: number;
};

export type StreakBucket = {
  length: number;
  frequency: number;
};

export type StreakAnalysis = {
  currentStreakType: "win" | "loss" | "none";
  currentStreakCount: number;
  maxWinStreak: number;
  maxLossStreak: number;
  avgWinStreakLength: number | null;
  avgLossStreakLength: number | null;
  bestWinStreakPnlUsd: number | null;
  worstLossStreakPnlUsd: number | null;
  winStreakDistribution: StreakBucket[];
  lossStreakDistribution: StreakBucket[];
};

function getTradeValidR(trade: ClosedDashboardTrade): number | null {
  if (
    trade.risk_usd == null ||
    !Number.isFinite(trade.risk_usd) ||
    trade.risk_usd <= 0
  ) {
    return null;
  }
  const rVal =
    trade.r_multiple != null && Number.isFinite(trade.r_multiple)
      ? trade.r_multiple
      : calculateRMultiple(trade.pnl_usd, trade.risk_usd);
  return rVal != null && Number.isFinite(rVal) ? rVal : null;
}

/**
 * Shared metric aggregator for any subset of closed trades.
 */
export function computeGroupMetrics(
  trades: readonly ClosedDashboardTrade[],
  key: string,
  label: string,
  breakevenThresholdUsd: number = DEFAULT_BREAKEVEN_USD
): GroupPerformanceMetrics {
  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let netPnlUsd = 0;
  let winPnlSum = 0;
  let lossPnlSum = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalR = 0;
  let rSampleCount = 0;

  for (const trade of trades) {
    const pnl = trade.pnl_usd;
    netPnlUsd += pnl;
    if (pnl > 0) grossProfit += pnl;
    else if (pnl < 0) grossLoss += Math.abs(pnl);

    const outcome = classifyTradeOutcome(pnl, breakevenThresholdUsd);
    if (outcome === "win") {
      wins += 1;
      winPnlSum += pnl;
    } else if (outcome === "loss") {
      losses += 1;
      lossPnlSum += pnl;
    } else {
      breakevens += 1;
    }

    const rVal = getTradeValidR(trade);
    if (rVal != null) {
      totalR += rVal;
      rSampleCount += 1;
    }
  }

  const count = trades.length;
  const decisiveCount = wins + losses;
  const winRatePercent =
    decisiveCount > 0 ? roundTo((wins / decisiveCount) * 100, 1) : null;

  let profitFactor: number | null = null;
  if (count > 0) {
    if (grossLoss > 0) profitFactor = roundTo(grossProfit / grossLoss, 2);
    else if (grossProfit > 0) profitFactor = Infinity;
  }

  const averageR = rSampleCount > 0 ? roundTo(totalR / rSampleCount, 2) : null;
  const expectancyUsd =
    decisiveCount > 0
      ? roundTo((winPnlSum + lossPnlSum) / decisiveCount, 2)
      : count > 0
      ? 0
      : null;

  return {
    key,
    label,
    count,
    wins,
    losses,
    breakevens,
    winRatePercent,
    netPnlUsd: roundTo(netPnlUsd, 2),
    totalR: roundTo(totalR, 2),
    averageR,
    expectancyUsd,
    profitFactor,
    rSampleCount,
  };
}

function groupAndSummarize<T extends ClosedDashboardTrade>(
  trades: readonly T[],
  keyFn: (t: T) => string,
  orderedKeys: readonly string[],
  threshold: number,
  includeEmptyOrdered: boolean = false
): GroupPerformanceMetrics[] {
  const buckets = new Map<string, T[]>();
  for (const t of trades) {
    const k = keyFn(t);
    const list = buckets.get(k);
    if (list) list.push(t);
    else buckets.set(k, [t]);
  }

  const result: GroupPerformanceMetrics[] = [];
  for (const k of orderedKeys) {
    const list = buckets.get(k) ?? [];
    if (list.length > 0 || includeEmptyOrdered) {
      result.push(computeGroupMetrics(list, k, k, threshold));
    }
  }
  for (const [k, list] of buckets.entries()) {
    if (!orderedKeys.includes(k) && list.length > 0) {
      result.push(computeGroupMetrics(list, k, k, threshold));
    }
  }
  return result;
}

/**
 * Computes grouped system-edge breakdowns across entry type, session, direction,
 * 4H bias, recent bias flip, plan adherence, checklist pass, and zone alignment.
 */
export function buildEdgeAnalytics(
  closedTrades: readonly ClosedAnalyticsTrade[],
  breakevenThresholdUsd: number = DEFAULT_BREAKEVEN_USD
): EdgeAnalyticsSummary {
  const untaggedCount = closedTrades.filter(
    (t) => !t.entry_type || !t.session || !t.htf_bias
  ).length;

  return {
    byEntryType: groupAndSummarize(
      closedTrades,
      (t) => (t.entry_type && t.entry_type.trim() ? t.entry_type : "Untagged"),
      ENTRY_TYPE_ORDER,
      breakevenThresholdUsd
    ),
    bySession: groupAndSummarize(
      closedTrades,
      (t) => (t.session && t.session.trim() ? t.session : "Untagged"),
      SESSION_ORDER,
      breakevenThresholdUsd
    ),
    byDirection: groupAndSummarize(
      closedTrades,
      (t) => (t.direction === "buy" ? "Buy" : "Sell"),
      ["Buy", "Sell"],
      breakevenThresholdUsd
    ),
    byHtfBias: groupAndSummarize(
      closedTrades,
      (t) =>
        t.htf_bias === "bullish"
          ? "Bullish"
          : t.htf_bias === "bearish"
          ? "Bearish"
          : "Untagged",
      ["Bullish", "Bearish", "Untagged"],
      breakevenThresholdUsd
    ),
    byBiasFlip: groupAndSummarize(
      closedTrades,
      (t) => (t.bias_flip_recent ? "Recent 4H Flip (<=3d)" : "Established 4H Trend"),
      ["Established 4H Trend", "Recent 4H Flip (<=3d)"],
      breakevenThresholdUsd,
      closedTrades.length > 0
    ),
    byFollowedPlan: groupAndSummarize(
      closedTrades,
      (t) => (t.followed_plan ? "Followed Plan" : "Broke Plan"),
      ["Followed Plan", "Broke Plan"],
      breakevenThresholdUsd,
      closedTrades.length > 0
    ),
    byChecklistPassed: groupAndSummarize(
      closedTrades,
      (t) => (t.checklist_passed ? "Checklist Passed" : "Skipped Checklist"),
      ["Checklist Passed", "Skipped Checklist"],
      breakevenThresholdUsd,
      closedTrades.length > 0
    ),
    byZoneCorrect: groupAndSummarize(
      closedTrades,
      (t) => (t.zone_correct ? "Correct Premium/Discount" : "Wrong/Unverified Zone"),
      ["Correct Premium/Discount", "Wrong/Unverified Zone"],
      breakevenThresholdUsd,
      closedTrades.length > 0
    ),
    untaggedCount,
  };
}

/**
 * Compares Planned R:R (tp_pips / sl_pips) against Achieved R (r_multiple)
 * for closed trades that have valid SL/TP distances and risk_usd > 0.
 */
export function analyzePlannedVsAchievedRR(
  closedTrades: readonly ClosedAnalyticsTrade[],
  timezone: string
): PlannedVsAchievedSummary {
  const tz = resolveTimezone(timezone);
  const points: PlannedVsAchievedPoint[] = [];

  for (const trade of sortClosedTradesAscending(closedTrades)) {
    const plannedRR = calculatePlannedRR(trade.sl_pips, trade.tp_pips);
    const achievedR = getTradeValidR(trade);
    if (plannedRR == null || achievedR == null) {
      continue;
    }
    points.push({
      id: trade.id,
      symbol: trade.symbol,
      direction: trade.direction,
      entryType: trade.entry_type ?? "Untagged",
      dateKey: formatDateKeyInTimezone(trade.close_time, tz),
      plannedRR: roundTo(plannedRR, 2),
      achievedR: roundTo(achievedR, 2),
      pnlUsd: roundTo(trade.pnl_usd, 2),
    });
  }

  const count = points.length;
  if (count === 0) {
    return {
      count: 0,
      avgPlannedRR: null,
      avgAchievedR: null,
      avgDiffR: null,
      capturePercent: null,
      points: [],
    };
  }

  const plannedSum = points.reduce((s, p) => s + p.plannedRR, 0);
  const achievedSum = points.reduce((s, p) => s + p.achievedR, 0);
  const avgPlannedRR = roundTo(plannedSum / count, 2);
  const avgAchievedR = roundTo(achievedSum / count, 2);
  const avgDiffR = roundTo(avgAchievedR - avgPlannedRR, 2);
  const capturePercent =
    avgPlannedRR > 0 ? roundTo((avgAchievedR / avgPlannedRR) * 100, 1) : null;

  return {
    count,
    avgPlannedRR,
    avgAchievedR,
    avgDiffR,
    capturePercent,
    points,
  };
}

/**
 * Tracks the opportunity cost of trades where SL was moved to breakeven (be_hit)
 * and price subsequently reached the original TP anyway (reached_tp_after_exit).
 */
export function analyzeBreakevenCost(
  closedTrades: readonly ClosedAnalyticsTrade[],
  timezone: string
): BreakevenCostSummary {
  const tz = resolveTimezone(timezone);
  const beTrades = sortClosedTradesAscending(closedTrades).filter((t) => t.be_hit);
  const totalBeHitCount = beTrades.length;

  const reachedTpTrades = beTrades.filter((t) => t.reached_tp_after_exit);
  const reachedTpCount = reachedTpTrades.length;
  const didNotReachTpCount = totalBeHitCount - reachedTpCount;
  const reachedTpRatePercent =
    totalBeHitCount > 0 ? roundTo((reachedTpCount / totalBeHitCount) * 100, 1) : null;

  let actualNetPnlUsd = 0;
  let actualTotalR = 0;
  let estimatedTradesCount = 0;
  let estFullPnlSum = 0;
  let estActualPnlOnEstimated = 0;
  let estFullRSum = 0;
  let estActualROnEstimated = 0;

  const items: BreakevenCostTradeItem[] = reachedTpTrades.map((trade) => {
    const actualPnl = roundTo(trade.pnl_usd, 2);
    const actualR = getTradeValidR(trade);
    const plannedRR = calculatePlannedRR(trade.sl_pips, trade.tp_pips);

    actualNetPnlUsd += actualPnl;
    if (actualR != null) {
      actualTotalR += actualR;
    }

    let estimatedFullTpUsd: number | null = null;
    let missedUsd: number | null = null;
    if (
      plannedRR != null &&
      trade.risk_usd != null &&
      Number.isFinite(trade.risk_usd) &&
      trade.risk_usd > 0
    ) {
      estimatedFullTpUsd = roundTo(plannedRR * trade.risk_usd, 2);
      missedUsd = roundTo(estimatedFullTpUsd - actualPnl, 2);
      estimatedTradesCount += 1;
      estFullPnlSum += estimatedFullTpUsd;
      estActualPnlOnEstimated += actualPnl;
      estFullRSum += plannedRR;
      estActualROnEstimated += actualR ?? 0;
    }

    return {
      id: trade.id,
      symbol: trade.symbol,
      direction: trade.direction,
      closeTime: trade.close_time,
      dateKey: formatDateKeyInTimezone(trade.close_time, tz),
      entryType: trade.entry_type ?? "Untagged",
      actualPnlUsd: actualPnl,
      actualR: actualR != null ? roundTo(actualR, 2) : null,
      plannedRR,
      estimatedFullTpUsd,
      missedUsd,
    };
  });

  const estimatedFullTpPnlUsd =
    estimatedTradesCount > 0 ? roundTo(estFullPnlSum, 2) : null;
  const estimatedFullTpR =
    estimatedTradesCount > 0 ? roundTo(estFullRSum, 2) : null;
  const missedPnlUsd =
    estimatedTradesCount > 0
      ? roundTo(estFullPnlSum - estActualPnlOnEstimated, 2)
      : null;
  const missedR =
    estimatedTradesCount > 0
      ? roundTo(estFullRSum - estActualROnEstimated, 2)
      : null;

  return {
    totalBeHitCount,
    reachedTpCount,
    didNotReachTpCount,
    reachedTpRatePercent,
    actualNetPnlUsd: roundTo(actualNetPnlUsd, 2),
    actualTotalR: roundTo(actualTotalR, 2),
    estimatedTradesCount,
    estimatedFullTpPnlUsd,
    estimatedFullTpR,
    missedPnlUsd,
    missedR,
    trades: items,
  };
}

const WEEKDAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function getWeekdayAndHourInTimezone(
  isoTimestamp: string,
  timezone: string
): { dayIndex: number; hour: number } | null {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    return null;
  }
  const tz = resolveTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(dt);

  const wd = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hrStr = parts.find((p) => p.type === "hour")?.value ?? "";
  const dayIndex = (WEEKDAY_ORDER as readonly string[]).indexOf(wd);
  const hour = Number(hrStr);

  if (dayIndex < 0 || !Number.isInteger(hour) || hour < 0 || hour > 23) {
    return null;
  }
  return { dayIndex, hour };
}

/**
 * Builds day-of-week (Mon-Sun), hour-of-day (00-23), and 7x24 heatmap matrix
 * in the user's local timezone using either entry time (open_time) or close_time.
 */
export function buildTimeHeatmap(
  closedTrades: readonly ClosedDashboardTrade[],
  options: {
    timezone: string;
    timeSource?: "open_time" | "close_time";
    breakevenThresholdUsd?: number;
  }
): TimeHeatmapData {
  const tz = resolveTimezone(options.timezone);
  const timeSource = options.timeSource ?? "open_time";
  const threshold = options.breakevenThresholdUsd ?? DEFAULT_BREAKEVEN_USD;

  type AccBucket = {
    count: number;
    wins: number;
    losses: number;
    breakevens: number;
    netPnlUsd: number;
    rSum: number;
    rCount: number;
  };

  const makeAcc = (): AccBucket => ({
    count: 0,
    wins: 0,
    losses: 0,
    breakevens: 0,
    netPnlUsd: 0,
    rSum: 0,
    rCount: 0,
  });

  const weekdayAcc = Array.from({ length: 7 }, makeAcc);
  const hourAcc = Array.from({ length: 24 }, makeAcc);
  const matrixAcc = Array.from({ length: 7 }, () =>
    Array.from({ length: 24 }, makeAcc)
  );

  for (const trade of closedTrades) {
    const ts = timeSource === "open_time" ? trade.open_time : trade.close_time;
    const coords = getWeekdayAndHourInTimezone(ts, tz);
    if (!coords) continue;

    const outcome = classifyTradeOutcome(trade.pnl_usd, threshold);
    const rVal = getTradeValidR(trade);

    const targets = [
      weekdayAcc[coords.dayIndex],
      hourAcc[coords.hour],
      matrixAcc[coords.dayIndex][coords.hour],
    ];
    for (const acc of targets) {
      acc.count += 1;
      acc.netPnlUsd += trade.pnl_usd;
      if (outcome === "win") acc.wins += 1;
      else if (outcome === "loss") acc.losses += 1;
      else acc.breakevens += 1;
      if (rVal != null) {
        acc.rSum += rVal;
        acc.rCount += 1;
      }
    }
  }

  let maxAbsWeekdayPnlUsd = 0;
  const byWeekday: WeekdaySummary[] = weekdayAcc.map((acc, dayIndex) => {
    const net = roundTo(acc.netPnlUsd, 2);
    if (Math.abs(net) > maxAbsWeekdayPnlUsd) {
      maxAbsWeekdayPnlUsd = Math.abs(net);
    }
    const decisive = acc.wins + acc.losses;
    return {
      dayIndex,
      label: WEEKDAY_ORDER[dayIndex],
      count: acc.count,
      wins: acc.wins,
      losses: acc.losses,
      breakevens: acc.breakevens,
      winRatePercent: decisive > 0 ? roundTo((acc.wins / decisive) * 100, 1) : null,
      netPnlUsd: net,
      averageR: acc.rCount > 0 ? roundTo(acc.rSum / acc.rCount, 2) : null,
    };
  });

  const byHour: HourSummary[] = hourAcc.map((acc, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")}:00`,
    count: acc.count,
    wins: acc.wins,
    losses: acc.losses,
    netPnlUsd: roundTo(acc.netPnlUsd, 2),
    averageR: acc.rCount > 0 ? roundTo(acc.rSum / acc.rCount, 2) : null,
  }));

  let maxAbsCellPnlUsd = 0;
  const matrix: HeatmapCell[][] = matrixAcc.map((row, dayIndex) =>
    row.map((acc, hour) => {
      const net = roundTo(acc.netPnlUsd, 2);
      if (Math.abs(net) > maxAbsCellPnlUsd) {
        maxAbsCellPnlUsd = Math.abs(net);
      }
      return {
        dayIndex,
        hour,
        count: acc.count,
        wins: acc.wins,
        losses: acc.losses,
        netPnlUsd: net,
        averageR: acc.rCount > 0 ? roundTo(acc.rSum / acc.rCount, 2) : null,
      };
    })
  );

  return {
    byWeekday,
    byHour,
    matrix,
    maxAbsCellPnlUsd: roundTo(maxAbsCellPnlUsd, 2),
    maxAbsWeekdayPnlUsd: roundTo(maxAbsWeekdayPnlUsd, 2),
  };
}

/**
 * Analyzes win and loss streaks ordered by close_time.
 */
export function analyzeStreaks(
  closedTrades: readonly ClosedDashboardTrade[],
  breakevenThresholdUsd: number = DEFAULT_BREAKEVEN_USD
): StreakAnalysis {
  const ordered = sortClosedTradesAscending(closedTrades);

  const winRunLengths: number[] = [];
  const lossRunLengths: number[] = [];
  let bestWinStreakPnlUsd: number | null = null;
  let worstLossStreakPnlUsd: number | null = null;

  let activeType: "win" | "loss" | "none" = "none";
  let activeLen = 0;
  let activePnl = 0;

  const commitRun = () => {
    if (activeType === "win" && activeLen > 0) {
      winRunLengths.push(activeLen);
      const roundedPnl = roundTo(activePnl, 2);
      if (bestWinStreakPnlUsd == null || roundedPnl > bestWinStreakPnlUsd) {
        bestWinStreakPnlUsd = roundedPnl;
      }
    } else if (activeType === "loss" && activeLen > 0) {
      lossRunLengths.push(activeLen);
      const roundedPnl = roundTo(activePnl, 2);
      if (worstLossStreakPnlUsd == null || roundedPnl < worstLossStreakPnlUsd) {
        worstLossStreakPnlUsd = roundedPnl;
      }
    }
  };

  for (const trade of ordered) {
    const outcome = classifyTradeOutcome(trade.pnl_usd, breakevenThresholdUsd);
    if (outcome === "win") {
      if (activeType === "win") {
        activeLen += 1;
        activePnl += trade.pnl_usd;
      } else {
        commitRun();
        activeType = "win";
        activeLen = 1;
        activePnl = trade.pnl_usd;
      }
    } else if (outcome === "loss") {
      if (activeType === "loss") {
        activeLen += 1;
        activePnl += trade.pnl_usd;
      } else {
        commitRun();
        activeType = "loss";
        activeLen = 1;
        activePnl = trade.pnl_usd;
      }
    } else {
      commitRun();
      activeType = "none";
      activeLen = 0;
      activePnl = 0;
    }
  }
  commitRun();

  const toDist = (lengths: number[]): StreakBucket[] => {
    const counts = new Map<number, number>();
    for (const len of lengths) {
      counts.set(len, (counts.get(len) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([length, frequency]) => ({ length, frequency }));
  };

  const maxWinStreak = winRunLengths.length > 0 ? Math.max(...winRunLengths) : 0;
  const maxLossStreak = lossRunLengths.length > 0 ? Math.max(...lossRunLengths) : 0;
  const avgWinStreakLength =
    winRunLengths.length > 0
      ? roundTo(winRunLengths.reduce((s, v) => s + v, 0) / winRunLengths.length, 2)
      : null;
  const avgLossStreakLength =
    lossRunLengths.length > 0
      ? roundTo(lossRunLengths.reduce((s, v) => s + v, 0) / lossRunLengths.length, 2)
      : null;

  return {
    currentStreakType: activeType,
    currentStreakCount: activeLen,
    maxWinStreak,
    maxLossStreak,
    avgWinStreakLength,
    avgLossStreakLength,
    bestWinStreakPnlUsd,
    worstLossStreakPnlUsd,
    winStreakDistribution: toDist(winRunLengths),
    lossStreakDistribution: toDist(lossRunLengths),
  };
}

// ============================================================================
// Phase 6: Psychology Analytics, Mistakes, Post-Loss Tilt & Weakness Tracking
// ============================================================================

export const PSYCHOLOGY_TRADE_SELECT_COLS =
  "id, symbol, direction, open_time, close_time, pnl_usd, risk_usd, r_multiple, session, entry_type, mental_state_before, emotion_tags_before, emotion_tags_after, mistake_tags, followed_plan, is_sample";

export const EMOTIONS_BEFORE_OPTIONS = [
  "calm",
  "confident",
  "anxious",
  "impatient",
  "FOMO",
  "angry",
  "bored",
  "overconfident",
  "tired",
  "distracted",
] as const;

export const EMOTIONS_AFTER_OPTIONS = [
  "relieved",
  "happy",
  "frustrated",
  "regretful",
  "angry",
  "greedy",
  "fearful",
  "neutral",
] as const;

export const MENTAL_STATE_LABELS: Record<number, string> = {
  1: "1 · Calm & Focused",
  2: "2 · Steady",
  3: "3 · Neutral / Alert",
  4: "4 · Tense / Distracted",
  5: "5 · Anxious / Impatient",
};

export type PsychologyTradeInput = DashboardTradeInput & {
  mental_state_before: number | null;
  emotion_tags_before: string[];
  emotion_tags_after: string[];
  mistake_tags: string[];
  followed_plan: boolean;
};

export type ClosedPsychologyTrade = PsychologyTradeInput & {
  close_time: string;
  pnl_usd: number;
};

export type AfterLossesBucketRow = GroupPerformanceMetrics & {
  mistakeRatePercent: number | null;
  brokePlanCount: number;
};

export type MentalStateTrendPoint = {
  index: number;
  id: string;
  dateKey: string;
  symbol: string;
  mentalState: number;
  rMultiple: number | null;
  pnlUsd: number;
  hadMistake: boolean;
};

export type MentalStateAnalysis = {
  byLevel: GroupPerformanceMetrics[];
  trend: MentalStateTrendPoint[];
  avgMentalState: number | null;
  calmWinRatePercent: number | null; // levels 1-2
  stressedWinRatePercent: number | null; // levels 4-5
};

export type MistakeOccurrenceSummary = {
  mistakeTag: string;
  last7DaysCount: number;
  last30DaysCount: number;
  allTimeCount: number;
  totalR: number;
  netPnlUsd: number;
};

export type WeeklyMistakePoint = {
  weekStartKey: string;
  weekLabel: string;
  totalCount: number;
  linkedCount: number;
};

function expandByTag(
  closedTrades: readonly ClosedPsychologyTrade[],
  getTags: (t: ClosedPsychologyTrade) => readonly string[],
  fallbackEmptyLabel: string | null,
  threshold: number
): GroupPerformanceMetrics[] {
  const buckets = new Map<string, ClosedPsychologyTrade[]>();
  for (const trade of closedTrades) {
    const rawTags = getTags(trade)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const uniqueTags = Array.from(new Set(rawTags));
    if (uniqueTags.length === 0) {
      if (fallbackEmptyLabel) {
        const list = buckets.get(fallbackEmptyLabel) ?? [];
        list.push(trade);
        buckets.set(fallbackEmptyLabel, list);
      }
      continue;
    }
    for (const tag of uniqueTags) {
      const list = buckets.get(tag) ?? [];
      list.push(trade);
      buckets.set(tag, list);
    }
  }

  return Array.from(buckets.entries()).map(([tag, list]) =>
    computeGroupMetrics(list, tag, tag, threshold)
  );
}

/**
 * Analyzes win rate, average R, and net P&L grouped by pre-entry emotion tags.
 */
export function analyzeEmotionsBefore(
  closedTrades: readonly ClosedPsychologyTrade[],
  breakevenThresholdUsd: number = DEFAULT_BREAKEVEN_USD
): GroupPerformanceMetrics[] {
  return expandByTag(
    closedTrades,
    (t) => t.emotion_tags_before ?? [],
    "Untagged",
    breakevenThresholdUsd
  ).sort((a, b) => {
    if (a.key === "Untagged") return 1;
    if (b.key === "Untagged") return -1;
    if (b.count !== a.count) return b.count - a.count;
    return a.key.localeCompare(b.key);
  });
}

/**
 * Computes total R lost, dollar cost, and frequency per mistake tag,
 * sorted with the costliest mistakes (lowest total R) first.
 */
export function analyzeMistakeCosts(
  closedTrades: readonly ClosedPsychologyTrade[],
  breakevenThresholdUsd: number = DEFAULT_BREAKEVEN_USD
): {
  byMistake: GroupPerformanceMetrics[];
  cleanTradesCount: number;
  mistakeTradesCount: number;
  cleanMetrics: GroupPerformanceMetrics;
  mistakeMetrics: GroupPerformanceMetrics;
} {
  const cleanTrades = closedTrades.filter(
    (t) => (t.mistake_tags ?? []).filter((s) => s.trim().length > 0).length === 0
  );
  const mistakeTrades = closedTrades.filter(
    (t) => (t.mistake_tags ?? []).filter((s) => s.trim().length > 0).length > 0
  );

  const byMistake = expandByTag(
    closedTrades,
    (t) => t.mistake_tags ?? [],
    null,
    breakevenThresholdUsd
  ).sort((a, b) => {
    if (a.totalR !== b.totalR) return a.totalR - b.totalR;
    if (a.netPnlUsd !== b.netPnlUsd) return a.netPnlUsd - b.netPnlUsd;
    return b.count - a.count;
  });

  return {
    byMistake,
    cleanTradesCount: cleanTrades.length,
    mistakeTradesCount: mistakeTrades.length,
    cleanMetrics: computeGroupMetrics(
      cleanTrades,
      "clean",
      "Clean Execution (0 Mistakes)",
      breakevenThresholdUsd
    ),
    mistakeMetrics: computeGroupMetrics(
      mistakeTrades,
      "mistakes",
      "Trades With Mistakes",
      breakevenThresholdUsd
    ),
  };
}

/**
 * Evaluates tilt/revenge behavior: performance on trades entered immediately after
 * 0 prior losses vs 1 loss vs 2+ consecutive losses across the account's closed sequence.
 */
export function analyzeAfterConsecutiveLosses(
  allAccountClosedTrades: readonly ClosedPsychologyTrade[],
  options?: {
    inRangeIds?: ReadonlySet<string>;
    breakevenThresholdUsd?: number;
  }
): AfterLossesBucketRow[] {
  const threshold = options?.breakevenThresholdUsd ?? DEFAULT_BREAKEVEN_USD;
  const inRangeIds = options?.inRangeIds;
  const ordered = sortClosedTradesAscending(allAccountClosedTrades);

  const buckets: Record<
    "zero" | "one" | "two_plus",
    ClosedPsychologyTrade[]
  > = {
    zero: [],
    one: [],
    two_plus: [],
  };

  let consecutiveLosses = 0;

  for (const trade of ordered) {
    const includeThis = !inRangeIds || inRangeIds.has(trade.id);
    if (includeThis) {
      if (consecutiveLosses === 0) buckets.zero.push(trade);
      else if (consecutiveLosses === 1) buckets.one.push(trade);
      else buckets.two_plus.push(trade);
    }

    const outcome = classifyTradeOutcome(trade.pnl_usd, threshold);
    if (outcome === "loss") {
      consecutiveLosses += 1;
    } else {
      consecutiveLosses = 0;
    }
  }

  const specs: Array<{
    key: "zero" | "one" | "two_plus";
    label: string;
  }> = [
    { key: "zero", label: "After Win / BE (0 Prior Losses)" },
    { key: "one", label: "After 1 Loss" },
    { key: "two_plus", label: "After 2+ Consecutive Losses" },
  ];

  return specs.map(({ key, label }) => {
    const subset = buckets[key];
    const base = computeGroupMetrics(subset, key, label, threshold);
    const mistakeCount = subset.filter(
      (t) => (t.mistake_tags ?? []).filter((s) => s.trim().length > 0).length > 0
    ).length;
    const brokePlanCount = subset.filter((t) => !t.followed_plan).length;
    return {
      ...base,
      mistakeRatePercent:
        subset.length > 0 ? roundTo((mistakeCount / subset.length) * 100, 1) : null,
      brokePlanCount,
    };
  });
}

/**
 * Analyzes mental_state_before (1..5) performance and trend over time.
 */
export function analyzeMentalState(
  closedTrades: readonly ClosedPsychologyTrade[],
  options: {
    timezone: string;
    breakevenThresholdUsd?: number;
  }
): MentalStateAnalysis {
  const tz = resolveTimezone(options.timezone);
  const threshold = options.breakevenThresholdUsd ?? DEFAULT_BREAKEVEN_USD;
  const ordered = sortClosedTradesAscending(closedTrades);

  const byLevelBuckets = new Map<number, ClosedPsychologyTrade[]>();
  const calmTrades: ClosedPsychologyTrade[] = [];
  const stressedTrades: ClosedPsychologyTrade[] = [];
  const trend: MentalStateTrendPoint[] = [];

  for (const trade of ordered) {
    const ms = trade.mental_state_before;
    if (ms == null || !Number.isInteger(ms) || ms < 1 || ms > 5) {
      continue;
    }
    const list = byLevelBuckets.get(ms) ?? [];
    list.push(trade);
    byLevelBuckets.set(ms, list);

    if (ms <= 2) calmTrades.push(trade);
    else if (ms >= 4) stressedTrades.push(trade);

    trend.push({
      index: trend.length + 1,
      id: trade.id,
      dateKey: formatDateKeyInTimezone(trade.close_time, tz),
      symbol: trade.symbol,
      mentalState: ms,
      rMultiple: getTradeValidR(trade),
      pnlUsd: roundTo(trade.pnl_usd, 2),
      hadMistake:
        (trade.mistake_tags ?? []).filter((s) => s.trim().length > 0).length > 0,
    });
  }

  const byLevel: GroupPerformanceMetrics[] = [1, 2, 3, 4, 5].map((lvl) =>
    computeGroupMetrics(
      byLevelBuckets.get(lvl) ?? [],
      String(lvl),
      MENTAL_STATE_LABELS[lvl] ?? `Level ${lvl}`,
      threshold
    )
  );

  const avgMentalState =
    trend.length > 0
      ? roundTo(
          trend.reduce((sum, pt) => sum + pt.mentalState, 0) / trend.length,
          2
        )
      : null;

  const calmSummary = computeGroupMetrics(calmTrades, "calm", "Calm (1-2)", threshold);
  const stressedSummary = computeGroupMetrics(
    stressedTrades,
    "stressed",
    "Stressed (4-5)",
    threshold
  );

  return {
    byLevel,
    trend,
    avgMentalState,
    calmWinRatePercent: calmSummary.winRatePercent,
    stressedWinRatePercent: stressedSummary.winRatePercent,
  };
}

/**
 * Counts mistake occurrences matching a linked mistake tag across 7d, 30d, and all time.
 */
export function countMistakeOccurrences(params: {
  trades: readonly ClosedPsychologyTrade[];
  mistakeTag: string;
  timezone: string;
  now?: Date;
}): MistakeOccurrenceSummary {
  const { trades, mistakeTag, timezone, now = new Date() } = params;
  const target = mistakeTag.trim().toLowerCase();
  const tz = resolveTimezone(timezone);
  const todayKey = getTodayDateKeyInTimezone(tz, now);
  const start7d = addDaysToDateKey(todayKey, -6);
  const start30d = addDaysToDateKey(todayKey, -29);

  let last7DaysCount = 0;
  let last30DaysCount = 0;
  let allTimeCount = 0;
  let totalR = 0;
  let netPnlUsd = 0;

  for (const trade of trades) {
    const matched = (trade.mistake_tags ?? []).some(
      (tag) => tag.trim().toLowerCase() === target
    );
    if (!matched) continue;

    allTimeCount += 1;
    netPnlUsd += trade.pnl_usd;
    const r = getTradeValidR(trade);
    if (r != null) totalR += r;

    const dateKey = formatDateKeyInTimezone(trade.close_time, tz);
    if (dateKey && dateKey >= start30d && dateKey <= todayKey) {
      last30DaysCount += 1;
      if (dateKey >= start7d) {
        last7DaysCount += 1;
      }
    }
  }

  return {
    mistakeTag,
    last7DaysCount,
    last30DaysCount,
    allTimeCount,
    totalR: roundTo(totalR, 2),
    netPnlUsd: roundTo(netPnlUsd, 2),
  };
}

/**
 * Builds an N-week series (Monday-Sunday in local timezone) showing total mistake
 * occurrences and linked-weakness occurrences per week for progress tracking.
 */
export function buildWeeklyMistakeSeries(params: {
  trades: readonly ClosedPsychologyTrade[];
  linkedMistakeTags?: readonly string[];
  timezone: string;
  weeksCount?: number;
  now?: Date;
}): WeeklyMistakePoint[] {
  const {
    trades,
    linkedMistakeTags = [],
    timezone,
    weeksCount = 8,
    now = new Date(),
  } = params;
  const tz = resolveTimezone(timezone);
  const todayKey = getTodayDateKeyInTimezone(tz, now);
  const parsed = parseDateKey(todayKey);
  if (!parsed) return [];

  const todayUtc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  const offsetFromMonday = (todayUtc.getUTCDay() + 6) % 7;
  const currentMondayKey = addDaysToDateKey(todayKey, -offsetFromMonday);

  const linkedSet = new Set(
    linkedMistakeTags.map((t) => t.trim().toLowerCase()).filter(Boolean)
  );

  const weeks: WeeklyMistakePoint[] = [];
  for (let i = weeksCount - 1; i >= 0; i--) {
    const wkStart = addDaysToDateKey(currentMondayKey, -i * 7);
    const wkEnd = addDaysToDateKey(wkStart, 6);
    const startParsed = parseDateKey(wkStart);
    const weekLabel = startParsed
      ? `${String(startParsed.month).padStart(2, "0")}/${String(startParsed.day).padStart(2, "0")}`
      : wkStart;

    let totalCount = 0;
    let linkedCount = 0;
    for (const trade of trades) {
      const dateKey = formatDateKeyInTimezone(trade.close_time, tz);
      if (!dateKey || dateKey < wkStart || dateKey > wkEnd) continue;

      const tags = (trade.mistake_tags ?? [])
        .map((t) => t.trim())
        .filter((t) => t.length > 0);
      totalCount += tags.length;
      if (linkedSet.size > 0) {
        linkedCount += tags.filter((t) => linkedSet.has(t.toLowerCase())).length;
      }
    }

    weeks.push({
      weekStartKey: wkStart,
      weekLabel,
      totalCount,
      linkedCount,
    });
  }

  return weeks;
}

// ============================================================================
// Phase 7: Guardrails, Cooldown & Daily/Weekly Review Summaries
// ============================================================================

export const GUARDRAIL_TRADE_SELECT_COLS =
  "id, symbol, direction, open_time, close_time, pnl_usd, risk_usd, r_multiple, session, entry_type, is_sample";

export const REVIEW_TRADE_SELECT_COLS =
  "id, symbol, direction, open_time, close_time, pnl_usd, risk_usd, r_multiple, session, entry_type, checklist_passed, followed_plan, emotion_tags_before, emotion_tags_after, mistake_tags, is_sample";

export type GuardrailEvaluation = {
  todayKey: string;
  currentConsecutiveLosses: number;
  cooldownActive: boolean;
  todayTradeCount: number;
  todayClosedPnlUsd: number;
  todayLossUsd: number;
  todayMaxRiskTrade: { id: string; symbol: string; riskUsd: number } | null;
  riskPerTradeBreached: boolean;
  dailyLossBreached: boolean;
  dailyLossReached: boolean;
  tradesPerDayBreached: boolean;
  tradesPerDayReached: boolean;
  anyBreach: boolean;
  breachMessages: string[];
};

export type ReviewTradeInput = DashboardTradeInput & {
  checklist_passed: boolean;
  followed_plan: boolean;
  emotion_tags_before: string[];
  emotion_tags_after: string[];
  mistake_tags: string[];
};

export type ClosedReviewTrade = ReviewTradeInput & {
  close_time: string;
  pnl_usd: number;
};

export type WeeklyMistakeSummary = {
  tag: string;
  count: number;
  totalR: number;
  netPnlUsd: number;
};

export type WeeklyEmotionLossSummary = {
  tag: string;
  lossCount: number;
  lossSharePercent: number;
  totalTradesCount: number;
  avgR: number | null;
};

export type WeeklyDayHighlight = {
  dateKey: string;
  netPnlUsd: number;
  tradeCount: number;
};

export type WeeklyReviewSummary = {
  weekStartKey: string;
  weekEndKey: string;
  totalTrades: number;
  wins: number;
  losses: number;
  breakevens: number;
  netPnlUsd: number;
  totalR: number;
  averageR: number | null;
  winRatePercent: number | null;
  followedPlanCount: number;
  followedPlanPercent: number | null;
  checklistPassedCount: number;
  checklistPassedPercent: number | null;
  topMistakes: WeeklyMistakeSummary[];
  lossLinkedEmotions: WeeklyEmotionLossSummary[];
  bestDay: WeeklyDayHighlight | null;
  worstDay: WeeklyDayHighlight | null;
  trades: ClosedReviewTrade[];
};

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  return addDaysToDateKey(dateKey, deltaDays);
}

/**
 * Returns the Monday-Sunday YYYY-MM-DD bounds containing the given YYYY-MM-DD dateKey.
 */
export function getWeekBoundsForDateKey(dateKey: string): {
  weekStartKey: string;
  weekEndKey: string;
} {
  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    return { weekStartKey: dateKey, weekEndKey: dateKey };
  }
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  const offsetFromMonday = (utc.getUTCDay() + 6) % 7;
  const weekStartKey = addDaysToDateKey(dateKey, -offsetFromMonday);
  const weekEndKey = addDaysToDateKey(weekStartKey, 6);
  return { weekStartKey, weekEndKey };
}

/**
 * Evaluates consecutive-loss cooldown and daily risk guardrails for an account.
 */
export function evaluateAccountGuardrails(
  trades: readonly DashboardTradeInput[],
  options: {
    timezone: string;
    breakevenThresholdUsd?: number;
    maxRiskPerTradeUsd: number;
    maxDailyLossUsd: number;
    maxTradesPerDay: number;
    includeSample?: boolean;
    now?: Date;
  }
): GuardrailEvaluation {
  const tz = resolveTimezone(options.timezone);
  const threshold = options.breakevenThresholdUsd ?? DEFAULT_BREAKEVEN_USD;
  const includeSample = options.includeSample ?? false;
  const now = options.now ?? new Date();
  const todayKey = getTodayDateKeyInTimezone(tz, now);

  const scopedTrades = trades.filter((t) => includeSample || !t.is_sample);

  // 1. Consecutive losses across closed trades (ordered by close_time)
  const closedOrdered = sortClosedTradesAscending(
    normalizeClosedTrades(scopedTrades)
  );
  let consecutiveLosses = 0;
  for (let i = closedOrdered.length - 1; i >= 0; i--) {
    const outcome = classifyTradeOutcome(closedOrdered[i].pnl_usd, threshold);
    if (outcome === "loss") {
      consecutiveLosses += 1;
    } else {
      break;
    }
  }

  // 2. Daily trade count, daily closed P&L, and max risk on today's trades
  let todayTradeCount = 0;
  let todayClosedPnlUsd = 0;
  let todayMaxRiskTrade: { id: string; symbol: string; riskUsd: number } | null =
    null;

  for (const trade of scopedTrades) {
    const openKey = formatDateKeyInTimezone(trade.open_time, tz);
    const hasPnl = trade.pnl_usd != null && Number.isFinite(trade.pnl_usd);
    const effectiveClose = hasPnl ? resolveEffectiveCloseTime(trade) : trade.close_time;
    const closeKey = effectiveClose
      ? formatDateKeyInTimezone(effectiveClose, tz)
      : "";

    const isOpenedToday = openKey === todayKey;
    const isClosedToday = closeKey === todayKey && hasPnl;

    if (isOpenedToday) {
      todayTradeCount += 1;
    }
    if (isClosedToday && trade.pnl_usd != null) {
      todayClosedPnlUsd += trade.pnl_usd;
    }
    if (
      (isOpenedToday || isClosedToday) &&
      trade.risk_usd != null &&
      Number.isFinite(trade.risk_usd) &&
      trade.risk_usd > 0
    ) {
      if (!todayMaxRiskTrade || trade.risk_usd > todayMaxRiskTrade.riskUsd) {
        todayMaxRiskTrade = {
          id: trade.id,
          symbol: trade.symbol,
          riskUsd: roundTo(trade.risk_usd, 2),
        };
      }
    }
  }

  const roundedTodayPnl = roundTo(todayClosedPnlUsd, 2);
  const todayLossUsd =
    roundedTodayPnl < 0 ? roundTo(Math.abs(roundedTodayPnl), 2) : 0;

  const maxRiskSetting =
    Number.isFinite(options.maxRiskPerTradeUsd) && options.maxRiskPerTradeUsd > 0
      ? options.maxRiskPerTradeUsd
      : 0;
  const maxLossSetting =
    Number.isFinite(options.maxDailyLossUsd) && options.maxDailyLossUsd > 0
      ? options.maxDailyLossUsd
      : 0;
  const maxTradesSetting =
    Number.isFinite(options.maxTradesPerDay) && options.maxTradesPerDay > 0
      ? options.maxTradesPerDay
      : 0;

  const riskPerTradeBreached =
    maxRiskSetting > 0 &&
    todayMaxRiskTrade != null &&
    todayMaxRiskTrade.riskUsd > maxRiskSetting;
  const dailyLossBreached = maxLossSetting > 0 && todayLossUsd > maxLossSetting;
  const dailyLossReached = maxLossSetting > 0 && todayLossUsd >= maxLossSetting;
  const tradesPerDayBreached =
    maxTradesSetting > 0 && todayTradeCount > maxTradesSetting;
  const tradesPerDayReached =
    maxTradesSetting > 0 && todayTradeCount >= maxTradesSetting;

  const breachMessages: string[] = [];
  if (riskPerTradeBreached && todayMaxRiskTrade) {
    breachMessages.push(
      `Max risk per trade breached today on ${todayMaxRiskTrade.symbol}: $${todayMaxRiskTrade.riskUsd.toFixed(2)} vs $${maxRiskSetting.toFixed(2)} limit.`
    );
  }
  if (dailyLossBreached) {
    breachMessages.push(
      `Max daily loss breached today: -$${todayLossUsd.toFixed(2)} vs -$${maxLossSetting.toFixed(2)} limit.`
    );
  }
  if (tradesPerDayBreached) {
    breachMessages.push(
      `Max trades per day breached today: ${todayTradeCount} trades logged vs ${maxTradesSetting} limit.`
    );
  }

  return {
    todayKey,
    currentConsecutiveLosses: consecutiveLosses,
    cooldownActive: consecutiveLosses >= 2,
    todayTradeCount,
    todayClosedPnlUsd: roundedTodayPnl,
    todayLossUsd,
    todayMaxRiskTrade,
    riskPerTradeBreached,
    dailyLossBreached,
    dailyLossReached,
    tradesPerDayBreached,
    tradesPerDayReached,
    anyBreach:
      riskPerTradeBreached || dailyLossBreached || tradesPerDayBreached,
    breachMessages,
  };
}

/**
 * Auto-summarizes a Monday-Sunday trading week from closed trades.
 */
export function buildWeeklyReviewSummary(
  trades: readonly ReviewTradeInput[],
  options: {
    weekStartKey: string;
    weekEndKey: string;
    timezone: string;
    breakevenThresholdUsd?: number;
    includeSample?: boolean;
  }
): WeeklyReviewSummary {
  const { weekStartKey, weekEndKey } = options;
  const tz = resolveTimezone(options.timezone);
  const threshold = options.breakevenThresholdUsd ?? DEFAULT_BREAKEVEN_USD;
  const includeSample = options.includeSample ?? false;

  const weekTrades = sortClosedTradesAscending(
    normalizeClosedTrades(trades).filter((t) => {
      if (!includeSample && t.is_sample) return false;
      const closeKey = formatDateKeyInTimezone(t.close_time, tz);
      return Boolean(
        closeKey && closeKey >= weekStartKey && closeKey <= weekEndKey
      );
    })
  );

  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let netPnlUsd = 0;
  let totalR = 0;
  let rCount = 0;
  let followedPlanCount = 0;
  let checklistPassedCount = 0;

  const mistakeMap = new Map<
    string,
    { count: number; totalR: number; netPnlUsd: number }
  >();
  const emotionMap = new Map<
    string,
    { lossCount: number; totalTradesCount: number; rSum: number; rCount: number }
  >();
  const dayMap = new Map<string, { netPnlUsd: number; tradeCount: number }>();

  for (const trade of weekTrades) {
    netPnlUsd += trade.pnl_usd;
    const outcome = classifyTradeOutcome(trade.pnl_usd, threshold);
    if (outcome === "win") wins += 1;
    else if (outcome === "loss") losses += 1;
    else breakevens += 1;

    if (trade.followed_plan) followedPlanCount += 1;
    if (trade.checklist_passed) checklistPassedCount += 1;

    const rVal = getTradeValidR(trade);
    if (rVal != null) {
      totalR += rVal;
      rCount += 1;
    }

    const dateKey = formatDateKeyInTimezone(trade.close_time, tz);
    if (dateKey) {
      const dayEntry = dayMap.get(dateKey) ?? { netPnlUsd: 0, tradeCount: 0 };
      dayEntry.netPnlUsd = roundTo(dayEntry.netPnlUsd + trade.pnl_usd, 2);
      dayEntry.tradeCount += 1;
      dayMap.set(dateKey, dayEntry);
    }

    const uniqueMistakes = Array.from(
      new Set(
        (trade.mistake_tags ?? []).map((s) => s.trim()).filter((s) => s.length > 0)
      )
    );
    for (const tag of uniqueMistakes) {
      const cur = mistakeMap.get(tag) ?? { count: 0, totalR: 0, netPnlUsd: 0 };
      cur.count += 1;
      cur.netPnlUsd = roundTo(cur.netPnlUsd + trade.pnl_usd, 2);
      if (rVal != null) cur.totalR = roundTo(cur.totalR + rVal, 2);
      mistakeMap.set(tag, cur);
    }

    const uniqueEmotionsBefore = Array.from(
      new Set(
        (trade.emotion_tags_before ?? [])
          .map((s) => s.trim())
          .filter((s) => s.length > 0)
      )
    );
    for (const tag of uniqueEmotionsBefore) {
      const cur = emotionMap.get(tag) ?? {
        lossCount: 0,
        totalTradesCount: 0,
        rSum: 0,
        rCount: 0,
      };
      cur.totalTradesCount += 1;
      if (outcome === "loss") cur.lossCount += 1;
      if (rVal != null) {
        cur.rSum += rVal;
        cur.rCount += 1;
      }
      emotionMap.set(tag, cur);
    }
  }

  const totalTrades = weekTrades.length;
  const decisive = wins + losses;
  const winRatePercent =
    decisive > 0 ? roundTo((wins / decisive) * 100, 1) : null;
  const followedPlanPercent =
    totalTrades > 0 ? roundTo((followedPlanCount / totalTrades) * 100, 1) : null;
  const checklistPassedPercent =
    totalTrades > 0
      ? roundTo((checklistPassedCount / totalTrades) * 100, 1)
      : null;

  const topMistakes: WeeklyMistakeSummary[] = Array.from(mistakeMap.entries())
    .map(([tag, v]) => ({
      tag,
      count: v.count,
      totalR: roundTo(v.totalR, 2),
      netPnlUsd: roundTo(v.netPnlUsd, 2),
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (a.totalR !== b.totalR) return a.totalR - b.totalR;
      return a.tag.localeCompare(b.tag);
    })
    .slice(0, 3);

  const lossLinkedEmotions: WeeklyEmotionLossSummary[] = Array.from(
    emotionMap.entries()
  )
    .filter(([, v]) => v.lossCount > 0)
    .map(([tag, v]) => ({
      tag,
      lossCount: v.lossCount,
      lossSharePercent: losses > 0 ? roundTo((v.lossCount / losses) * 100, 1) : 0,
      totalTradesCount: v.totalTradesCount,
      avgR: v.rCount > 0 ? roundTo(v.rSum / v.rCount, 2) : null,
    }))
    .sort((a, b) => {
      if (b.lossCount !== a.lossCount) return b.lossCount - a.lossCount;
      return (a.avgR ?? 0) - (b.avgR ?? 0);
    });

  let bestDay: WeeklyDayHighlight | null = null;
  let worstDay: WeeklyDayHighlight | null = null;
  for (const [dateKey, info] of dayMap.entries()) {
    if (!bestDay || info.netPnlUsd > bestDay.netPnlUsd) {
      bestDay = { dateKey, netPnlUsd: info.netPnlUsd, tradeCount: info.tradeCount };
    }
    if (!worstDay || info.netPnlUsd < worstDay.netPnlUsd) {
      worstDay = { dateKey, netPnlUsd: info.netPnlUsd, tradeCount: info.tradeCount };
    }
  }

  return {
    weekStartKey,
    weekEndKey,
    totalTrades,
    wins,
    losses,
    breakevens,
    netPnlUsd: roundTo(netPnlUsd, 2),
    totalR: roundTo(totalR, 2),
    averageR: rCount > 0 ? roundTo(totalR / rCount, 2) : null,
    winRatePercent,
    followedPlanCount,
    followedPlanPercent,
    checklistPassedCount,
    checklistPassedPercent,
    topMistakes,
    lossLinkedEmotions,
    bestDay,
    worstDay,
    trades: weekTrades,
  };
}

// ============================================================================
// Phase 8: Exness CSV Import, Duplicate Hash & Full CSV Backup Export
// ============================================================================

export type CsvColumnMapping = {
  symbol: string;
  direction: string;
  lot_size: string;
  open_time: string;
  close_time: string;
  entry_price: string;
  exit_price: string;
  stop_loss: string;
  take_profit: string;
  profit: string;
  commission: string;
  swap: string;
  ticket: string;
  notes: string;
};

export type ParsedCsvTable = {
  headers: string[];
  rows: string[][];
  delimiter: string;
};

export type CsvImportCandidate = {
  rowNumber: number;
  status: "ready" | "skipped";
  skipReason?: string;
  rawSummary: string;
  importHash?: string;
  trade?: TradeInsert;
};

const CSV_HEADER_ALIASES: Record<keyof CsvColumnMapping, string[]> = {
  symbol: ["symbol", "instrument", "pair", "item", "asset", "market"],
  direction: ["type", "direction", "side", "cmd", "action", "order type"],
  lot_size: [
    "volume",
    "lots",
    "lot",
    "lot size",
    "lot_size",
    "size",
    "qty",
    "quantity",
  ],
  open_time: [
    "open time",
    "opening time",
    "open_time",
    "time open",
    "entry time",
    "open date",
    "time",
  ],
  close_time: [
    "close time",
    "closing time",
    "close_time",
    "time close",
    "exit time",
    "close date",
  ],
  entry_price: [
    "open price",
    "opening price",
    "entry price",
    "entry_price",
    "price open",
    "price",
  ],
  exit_price: [
    "close price",
    "closing price",
    "exit price",
    "exit_price",
    "price close",
  ],
  stop_loss: ["s/l", "sl", "stop loss", "stop_loss", "sl price"],
  take_profit: ["t/p", "tp", "take profit", "take_profit", "tp price"],
  profit: [
    "profit",
    "pnl",
    "pnl_usd",
    "net profit",
    "profit usd",
    "p/l",
    "profit/loss",
    "realized pnl",
  ],
  commission: ["commission", "commissions", "comm", "fee", "fees"],
  swap: ["swap", "swaps", "rollover"],
  ticket: [
    "ticket",
    "deal",
    "deal id",
    "order",
    "order id",
    "position",
    "position id",
    "id",
  ],
  notes: ["comment", "comments", "notes", "note"],
};

function detectCsvDelimiter(headerLine: string): string {
  const candidates = [",", ";", "\t"] as const;
  let best = ",";
  let bestCount = -1;
  for (const delim of candidates) {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < headerLine.length; i++) {
      const ch = headerLine[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delim) count += 1;
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

/**
 * Parses CSV/TSV text respecting RFC-4180 quotes, UTF-8 BOM, CRLF/LF, and comma/semicolon/tab delimiters.
 */
export function parseCsvText(rawText: string): ParsedCsvTable {
  const clean = rawText.replace(/^\uFEFF/, "");
  const firstBreak = clean.search(/\r?\n/);
  const firstLine = firstBreak === -1 ? clean : clean.slice(0, firstBreak);
  const delimiter = detectCsvDelimiter(firstLine);

  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") {
        i += 1;
      }
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) {
        records.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) {
      records.push(row);
    }
  }

  if (records.length === 0) {
    return { headers: [], rows: [], delimiter };
  }

  const headers = records[0].map((h) => h.trim());
  const rows = records.slice(1).map((r) => {
    const padded = [...r];
    while (padded.length < headers.length) padded.push("");
    return padded;
  });

  return { headers, rows, delimiter };
}

function normalizeCsvHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

/**
 * Best-effort auto-detection of Exness / MT4 / MT5 CSV column headers.
 */
export function autoDetectExnessMapping(
  headers: readonly string[]
): CsvColumnMapping {
  const mapping: CsvColumnMapping = {
    symbol: "",
    direction: "",
    lot_size: "",
    open_time: "",
    close_time: "",
    entry_price: "",
    exit_price: "",
    stop_loss: "",
    take_profit: "",
    profit: "",
    commission: "",
    swap: "",
    ticket: "",
    notes: "",
  };

  const normalizedHeaders = headers.map((raw) => ({
    raw,
    norm: normalizeCsvHeader(raw),
  }));

  (Object.keys(CSV_HEADER_ALIASES) as Array<keyof CsvColumnMapping>).forEach(
    (fieldKey) => {
      const aliases = CSV_HEADER_ALIASES[fieldKey];
      for (const alias of aliases) {
        const match = normalizedHeaders.find((h) => h.norm === alias);
        if (match) {
          mapping[fieldKey] = match.raw;
          return;
        }
      }
      for (const alias of aliases) {
        if (alias.length < 3) continue;
        const match = normalizedHeaders.find((h) => h.norm.includes(alias));
        if (match) {
          mapping[fieldKey] = match.raw;
          return;
        }
      }
    }
  );

  return mapping;
}

/**
 * Normalizes an Exness symbol string and optionally strips broker suffixes like 'm' or 'c' (e.g. XAUUSDm -> XAUUSD).
 */
export function normalizeImportedSymbol(
  rawSymbol: string,
  stripExnessSuffix: boolean
): string {
  const trimmed = rawSymbol.trim();
  if (!trimmed) return "";
  let upper = normalizeSymbol(trimmed);
  if (stripExnessSuffix && upper.length > 6 && /^[A-Z0-9]+[MC]$/.test(upper)) {
    const candidate = upper.slice(0, -1);
    if (/^[A-Z]{6}$/.test(candidate)) {
      upper = candidate;
    }
  }
  return upper;
}

export function normalizeImportedDirection(raw: string): Direction | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (v === "buy" || v === "long" || v === "0" || v.startsWith("buy ")) {
    return "buy";
  }
  if (v === "sell" || v === "short" || v === "1" || v.startsWith("sell ")) {
    return "sell";
  }
  return null;
}

function parseLocaleCsvNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(/\$/g, "");
  if (!cleaned) return null;
  let normalized = cleaned;
  const hasComma = normalized.includes(",");
  const hasDot = normalized.includes(".");
  if (hasComma && hasDot) {
    if (normalized.lastIndexOf(",") > normalized.lastIndexOf(".")) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = normalized.replace(/,/g, "");
    }
  } else if (hasComma) {
    normalized = normalized.replace(",", ".");
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function wallClockInTimezoneToUtcIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timezone: string
): string | null {
  const tz = resolveTimezone(timezone);
  const guessMs = Date.UTC(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(guessMs)) return null;

  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const getOffsetMs = (ms: number) => {
    const parts = fmt.formatToParts(new Date(ms));
    const y = Number(parts.find((p) => p.type === "year")?.value ?? 0);
    const m = Number(parts.find((p) => p.type === "month")?.value ?? 0);
    const d = Number(parts.find((p) => p.type === "day")?.value ?? 0);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const min = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    const sec = Number(parts.find((p) => p.type === "second")?.value ?? 0);
    return Date.UTC(y, m - 1, d, h, min, sec) - ms;
  };

  const firstPass = guessMs - getOffsetMs(guessMs);
  const secondPass = guessMs - getOffsetMs(firstPass);
  return new Date(secondPass).toISOString();
}

/**
 * Parses Exness/MT4/MT5/ISO timestamps into UTC ISO strings.
 */
export function parseCsvTimestamp(
  raw: string,
  csvTimezone: string = "UTC"
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const dt = new Date(trimmed);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  let match =
    /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/.exec(
      trimmed
    );
  if (match) {
    return wallClockInTimezoneToUtcIso(
      Number(match[1]),
      Number(match[2]),
      Number(match[3]),
      Number(match[4] ?? 0),
      Number(match[5] ?? 0),
      Number(match[6] ?? 0),
      csvTimezone
    );
  }

  match =
    /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/.exec(
      trimmed
    );
  if (match) {
    return wallClockInTimezoneToUtcIso(
      Number(match[3]),
      Number(match[2]),
      Number(match[1]),
      Number(match[4] ?? 0),
      Number(match[5] ?? 0),
      Number(match[6] ?? 0),
      csvTimezone
    );
  }

  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
}

export async function computeTradeImportHash(params: {
  accountId: string;
  ticket: string;
  symbol: string;
  direction: Direction;
  lotSize: number;
  openTimeIso: string;
  closeTimeIso: string | null;
  entryPrice: number;
  pnlUsd: number | null;
}): Promise<string> {
  const canonical = [
    params.accountId,
    params.ticket.trim(),
    params.symbol,
    params.direction,
    params.lotSize.toFixed(4),
    params.openTimeIso,
    params.closeTimeIso ?? "",
    params.entryPrice.toFixed(6),
    params.pnlUsd != null ? params.pnlUsd.toFixed(2) : "",
  ].join("|");

  const encoded = new TextEncoder().encode(canonical);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `exness_v1:${hex}`;
}

export async function buildCsvImportCandidates(params: {
  table: ParsedCsvTable;
  mapping: CsvColumnMapping;
  userId: string;
  accountId: string;
  pipSizeMap: PipSizeMap;
  csvTimezone?: string;
  stripExnessSuffix?: boolean;
}): Promise<CsvImportCandidate[]> {
  const {
    table,
    mapping,
    userId,
    accountId,
    pipSizeMap,
    csvTimezone = "UTC",
    stripExnessSuffix = true,
  } = params;

  const colIndex = new Map<string, number>();
  table.headers.forEach((h, i) => {
    if (!colIndex.has(h)) colIndex.set(h, i);
  });

  const getVal = (row: string[], headerName: string): string => {
    if (!headerName) return "";
    const idx = colIndex.get(headerName);
    return idx != null ? row[idx] ?? "" : "";
  };

  const candidates: CsvImportCandidate[] = [];

  for (let idx = 0; idx < table.rows.length; idx++) {
    const row = table.rows[idx];
    const rowNumber = idx + 2;

    const rawSymbol = getVal(row, mapping.symbol);
    const rawDir = getVal(row, mapping.direction);
    const rawLots = getVal(row, mapping.lot_size);
    const rawOpen = getVal(row, mapping.open_time);
    const rawClose = getVal(row, mapping.close_time);
    const rawEntry = getVal(row, mapping.entry_price);
    const rawExit = getVal(row, mapping.exit_price);
    const rawSl = getVal(row, mapping.stop_loss);
    const rawTp = getVal(row, mapping.take_profit);
    const rawProfit = getVal(row, mapping.profit);
    const rawComm = getVal(row, mapping.commission);
    const rawSwap = getVal(row, mapping.swap);
    const rawTicket = getVal(row, mapping.ticket);
    const rawNotes = getVal(row, mapping.notes);

    const summaryBase = `${rawSymbol || "?"} ${rawDir || "?"} ${rawLots || "?"}`;

    const symbol = normalizeImportedSymbol(rawSymbol, stripExnessSuffix);
    const direction = normalizeImportedDirection(rawDir);
    if (!symbol || !direction) {
      candidates.push({
        rowNumber,
        status: "skipped",
        skipReason: `Non-trade or missing symbol/direction (${rawDir || rawSymbol || "empty"})`,
        rawSummary: summaryBase,
      });
      continue;
    }

    const lotSize = parseLocaleCsvNumber(rawLots);
    const entryPrice = parseLocaleCsvNumber(rawEntry);
    const openTimeIso = parseCsvTimestamp(rawOpen, csvTimezone);
    if (
      lotSize == null ||
      lotSize <= 0 ||
      entryPrice == null ||
      entryPrice <= 0 ||
      !openTimeIso
    ) {
      candidates.push({
        rowNumber,
        status: "skipped",
        skipReason: "Missing or invalid lot size, entry price, or open time",
        rawSummary: summaryBase,
      });
      continue;
    }

    const closeTimeIso = rawClose ? parseCsvTimestamp(rawClose, csvTimezone) : null;
    const exitPrice = rawExit ? parseLocaleCsvNumber(rawExit) : null;
    const slParsed = rawSl ? parseLocaleCsvNumber(rawSl) : null;
    const stopLoss = slParsed != null && slParsed > 0 ? slParsed : null;
    const tpParsed = rawTp ? parseLocaleCsvNumber(rawTp) : null;
    const takeProfit = tpParsed != null && tpParsed > 0 ? tpParsed : null;

    const profitNum = rawProfit ? parseLocaleCsvNumber(rawProfit) : null;
    const commNum = rawComm ? parseLocaleCsvNumber(rawComm) ?? 0 : 0;
    const swapNum = rawSwap ? parseLocaleCsvNumber(rawSwap) ?? 0 : 0;
    const pnlUsd =
      profitNum != null ? roundTo(profitNum + commNum + swapNum, 2) : null;

    const pipSize = getPipSize(symbol, pipSizeMap);
    const slPips =
      stopLoss != null ? calculatePips(entryPrice, stopLoss, pipSize) : null;
    const tpPips =
      takeProfit != null ? calculatePips(entryPrice, takeProfit, pipSize) : null;
    const riskUsd =
      slPips != null && slPips > 0
        ? calculateRiskUsdFromLot({ lotSize, slPips, symbol, pipSize })
        : null;
    const rMultiple = calculateRMultiple(pnlUsd, riskUsd);

    const importHash = await computeTradeImportHash({
      accountId,
      ticket: rawTicket,
      symbol,
      direction,
      lotSize,
      openTimeIso,
      closeTimeIso,
      entryPrice,
      pnlUsd,
    });

    const trade: TradeInsert = {
      user_id: userId,
      account_id: accountId,
      symbol,
      direction,
      lot_size: lotSize,
      open_time: openTimeIso,
      close_time: closeTimeIso,
      entry_price: entryPrice,
      exit_price: exitPrice != null && exitPrice > 0 ? exitPrice : null,
      stop_loss: stopLoss,
      take_profit: takeProfit,
      pnl_usd: pnlUsd,
      sl_pips: slPips,
      tp_pips: tpPips,
      risk_usd: riskUsd,
      r_multiple: rMultiple,
      session: null,
      htf_bias: null,
      entry_type: null,
      notes: rawNotes.trim() || null,
      import_hash: importHash,
      is_sample: false,
    };

    candidates.push({
      rowNumber,
      status: "ready",
      rawSummary: `${symbol} ${direction.toUpperCase()} ${lotSize.toFixed(2)} · ${
        pnlUsd != null
          ? `${pnlUsd >= 0 ? "+" : "-"}$${Math.abs(pnlUsd).toFixed(2)}`
          : "Open"
      }`,
      importHash,
      trade,
    });
  }

  return candidates;
}

function escapeCsvCell(value: unknown): string {
  if (value == null) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports full trade records (with account name & type) to RFC-4180 CSV for offline backup.
 */
export function exportTradesToCsv(
  trades: readonly TradeRow[],
  accounts: readonly AccountRow[]
): string {
  const accountMap = new Map<string, AccountRow>();
  for (const acc of accounts) {
    accountMap.set(acc.id, acc);
  }

  const headers = [
    "id",
    "account_id",
    "account_name",
    "account_type",
    "symbol",
    "direction",
    "lot_size",
    "open_time",
    "close_time",
    "entry_price",
    "exit_price",
    "stop_loss",
    "take_profit",
    "pnl_usd",
    "sl_pips",
    "tp_pips",
    "risk_usd",
    "r_multiple",
    "session",
    "htf_bias",
    "bias_flip_recent",
    "entry_type",
    "zone_correct",
    "liquidity_target",
    "be_hit",
    "partial_taken",
    "reached_tp_after_exit",
    "checklist_passed",
    "checklist_items",
    "followed_plan",
    "mental_state_before",
    "emotion_tags_before",
    "emotion_tags_after",
    "what_i_felt_during",
    "mistake_tags",
    "mistake_explanation",
    "lesson_learned",
    "notes",
    "is_sample",
    "import_hash",
    "created_at",
  ];

  const lines = [headers.join(",")];
  for (const t of trades) {
    const acc = accountMap.get(t.account_id);
    const items: ChecklistItems = t.checklist_items ?? {};
    const rowValues = [
      t.id,
      t.account_id,
      acc?.name ?? "",
      acc?.type ?? "",
      t.symbol,
      t.direction,
      t.lot_size,
      t.open_time,
      t.close_time,
      t.entry_price,
      t.exit_price,
      t.stop_loss,
      t.take_profit,
      t.pnl_usd,
      t.sl_pips,
      t.tp_pips,
      t.risk_usd,
      t.r_multiple,
      t.session,
      t.htf_bias,
      t.bias_flip_recent,
      t.entry_type,
      t.zone_correct,
      t.liquidity_target,
      t.be_hit,
      t.partial_taken,
      t.reached_tp_after_exit,
      t.checklist_passed,
      JSON.stringify(items),
      t.followed_plan,
      t.mental_state_before,
      (t.emotion_tags_before ?? []).join("; "),
      (t.emotion_tags_after ?? []).join("; "),
      t.what_i_felt_during,
      (t.mistake_tags ?? []).join("; "),
      t.mistake_explanation,
      t.lesson_learned,
      t.notes,
      t.is_sample,
      t.import_hash,
      t.created_at,
    ];
    lines.push(rowValues.map(escapeCsvCell).join(","));
  }

  return lines.join("\r\n");
}
