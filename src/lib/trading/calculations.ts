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

export function isClosedDashboardTrade(
  trade: DashboardTradeInput
): trade is ClosedDashboardTrade {
  return (
    trade.close_time != null &&
    trade.close_time.trim() !== "" &&
    !Number.isNaN(new Date(trade.close_time).getTime()) &&
    trade.pnl_usd != null &&
    Number.isFinite(trade.pnl_usd)
  );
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
    trades.filter((t): t is T & ClosedDashboardTrade => {
      if (!isClosedDashboardTrade(t)) {
        return false;
      }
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
  for (const [key, count] of counts.entries()) {
    if (!orderedKeys.includes(key) && count > 0) {
      items.push({
        name: key,
        count,
        percent: roundTo((count / total) * 100, 1),
        color: colors[key] ?? "#71717a",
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
