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
