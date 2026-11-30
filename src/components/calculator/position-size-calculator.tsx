"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Calculator, Check } from "lucide-react";
import type { PipSizeMap } from "@/types/database";
import {
  calculatePositionSize,
  getContractSize,
  getPipSize,
  normalizeSymbol,
} from "@/lib/trading/calculations";

const COMMON_SYMBOLS = ["XAUUSD", "EURUSD", "GBPAUD"] as const;

type SlInputMode = "prices" | "pips";

type PositionSizeCalculatorProps = {
  initialBalance: number;
  pipSizeMap: PipSizeMap;
  maxRiskPerTradeUsd?: number | null;
  symbol?: string;
  entryPrice?: string;
  stopLoss?: string;
  onSymbolChange?: (nextSymbol: string) => void;
  onEntryPriceChange?: (nextEntry: string) => void;
  onStopLossChange?: (nextSl: string) => void;
  onApplyLotSize?: (lotSize: number, slPips: number) => void;
  embedded?: boolean;
};

export function PositionSizeCalculator({
  initialBalance,
  pipSizeMap,
  maxRiskPerTradeUsd,
  symbol: controlledSymbol,
  entryPrice: controlledEntry,
  stopLoss: controlledStopLoss,
  onSymbolChange,
  onEntryPriceChange,
  onStopLossChange,
  onApplyLotSize,
  embedded = false,
}: PositionSizeCalculatorProps) {
  const [balanceInput, setBalanceInput] = useState(() =>
    initialBalance > 0 ? String(initialBalance) : "1000"
  );
  const [riskPercentInput, setRiskPercentInput] = useState("1");
  const [internalSymbol, setInternalSymbol] = useState(
    controlledSymbol ?? "XAUUSD"
  );
  const [slMode, setSlMode] = useState<SlInputMode>("prices");
  const [internalEntry, setInternalEntry] = useState(controlledEntry ?? "");
  const [internalSl, setInternalSl] = useState(controlledStopLoss ?? "");
  const [slPipsInput, setSlPipsInput] = useState("50");
  const [copiedNotice, setCopiedNotice] = useState(false);

  const symbol = controlledSymbol ?? internalSymbol;
  const entryPrice = controlledEntry ?? internalEntry;
  const stopLoss = controlledStopLoss ?? internalSl;

  function updateSymbol(next: string) {
    const clean = normalizeSymbol(next);
    if (onSymbolChange) {
      onSymbolChange(clean);
    } else {
      setInternalSymbol(clean);
    }
  }

  function updateEntry(next: string) {
    if (onEntryPriceChange) {
      onEntryPriceChange(next);
    } else {
      setInternalEntry(next);
    }
  }

  function updateStopLoss(next: string) {
    if (onStopLossChange) {
      onStopLossChange(next);
    } else {
      setInternalSl(next);
    }
  }

  const pipSize = getPipSize(symbol, pipSizeMap);
  const contractSize = getContractSize(symbol);
  const normalizedSym = normalizeSymbol(symbol);
  const isNonUsdQuote =
    normalizedSym.length === 6 &&
    !normalizedSym.endsWith("USD") &&
    !normalizedSym.startsWith("XAU");

  const result = useMemo(() => {
    const balance = Number(balanceInput);
    const riskPct = Number(riskPercentInput);
    const entryNum = Number(entryPrice);
    const slNum = Number(stopLoss);
    const pipsNum = Number(slPipsInput);

    return calculatePositionSize({
      accountBalance: balance,
      riskPercent: riskPct,
      symbol,
      pipSize,
      entryPrice:
        slMode === "prices" && entryPrice.trim() !== "" ? entryNum : null,
      stopLoss:
        slMode === "prices" && stopLoss.trim() !== "" ? slNum : null,
      slPipsOverride:
        slMode === "pips" && slPipsInput.trim() !== "" ? pipsNum : null,
      lotStep: 0.01,
      minLot: 0.01,
      maxRiskPerTradeUsd,
    });
  }, [
    balanceInput,
    riskPercentInput,
    symbol,
    pipSize,
    slMode,
    entryPrice,
    stopLoss,
    slPipsInput,
    maxRiskPerTradeUsd,
  ]);

  function handleUseLotSize() {
    if (!result.valid || result.suggestedLotSize <= 0 || !onApplyLotSize) {
      return;
    }
    onApplyLotSize(result.suggestedLotSize, result.slPips);
    setCopiedNotice(true);
    window.setTimeout(() => setCopiedNotice(false), 1800);
  }

  const standaloneTradeQuery = new URLSearchParams();
  if (normalizedSym) standaloneTradeQuery.set("symbol", normalizedSym);
  if (slMode === "prices" && entryPrice.trim()) {
    standaloneTradeQuery.set("entry", entryPrice.trim());
  }
  if (slMode === "prices" && stopLoss.trim()) {
    standaloneTradeQuery.set("sl", stopLoss.trim());
  }
  if (result.valid && result.suggestedLotSize > 0) {
    standaloneTradeQuery.set("lot", result.suggestedLotSize.toFixed(2));
  }

  return (
    <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Position Size Calculator
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <span className="font-mono">
            Pip size: {pipSize} · Contract:{" "}
            {contractSize.toLocaleString("en-US")}
          </span>
          {!embedded && (
            <Link
              href="/settings"
              className="text-emerald-400 hover:text-emerald-300"
            >
              Settings
            </Link>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor={embedded ? "calc-balance-emb" : "calc-balance"}
            className="mb-1.5 block text-xs font-medium text-zinc-400"
          >
            Account Balance ($)
          </label>
          <input
            id={embedded ? "calc-balance-emb" : "calc-balance"}
            type="number"
            step="0.01"
            min="0"
            value={balanceInput}
            onChange={(e) => setBalanceInput(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor={embedded ? "calc-risk-pct-emb" : "calc-risk-pct"}
            className="mb-1.5 block text-xs font-medium text-zinc-400"
          >
            Risk % per Trade
          </label>
          <div className="flex gap-1.5">
            <input
              id={embedded ? "calc-risk-pct-emb" : "calc-risk-pct"}
              type="number"
              step="0.1"
              min="0.05"
              value={riskPercentInput}
              onChange={(e) => setRiskPercentInput(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
            {["0.5", "1", "2"].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRiskPercentInput(preset)}
                className={`rounded-lg border px-2 py-1 text-xs font-mono transition ${
                  riskPercentInput === preset
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {preset}%
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor={embedded ? "calc-symbol-emb" : "calc-symbol"}
            className="mb-1.5 block text-xs font-medium text-zinc-400"
          >
            Symbol
          </label>
          <div className="flex gap-1.5">
            <input
              id={embedded ? "calc-symbol-emb" : "calc-symbol"}
              type="text"
              value={symbol}
              onChange={(e) => updateSymbol(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm uppercase text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
            {!embedded && (
              <div className="flex gap-1">
                {COMMON_SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => updateSymbol(sym)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                      normalizedSym === sym
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {sym.slice(0, 3)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>SL Distance Input</span>
            <button
              type="button"
              onClick={() =>
                setSlMode((prev) => (prev === "prices" ? "pips" : "prices"))
              }
              className="text-emerald-400 hover:text-emerald-300"
            >
              {slMode === "prices" ? "Switch to pips" : "Switch to prices"}
            </button>
          </div>

          {slMode === "prices" ? (
            <div className="grid grid-cols-2 gap-2">
              <input
                aria-label="Calculator entry price"
                type="number"
                step="any"
                placeholder="Entry"
                value={entryPrice}
                onChange={(e) => updateEntry(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
              <input
                aria-label="Calculator stop loss price"
                type="number"
                step="any"
                placeholder="SL Price"
                value={stopLoss}
                onChange={(e) => updateStopLoss(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          ) : (
            <input
              aria-label="Stop loss distance in pips"
              type="number"
              step="0.1"
              min="0.1"
              placeholder="SL pips (e.g. 50)"
              value={slPipsInput}
              onChange={(e) => setSlPipsInput(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
          )}
        </div>
      </div>

      {result.valid ? (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                Target Dollar Risk
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-zinc-100">
                ${result.targetRiskUsd.toFixed(2)}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                SL Distance
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-zinc-100">
                {result.slPips} pips
              </p>
              <p className="text-[11px] text-zinc-500">
                pip size: {result.pipSize}
              </p>
            </div>

            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
              <p className="text-[11px] uppercase tracking-wider text-emerald-400">
                Suggested Lot (↓ 0.01)
              </p>
              <p className="mt-1 font-mono text-lg font-bold text-emerald-300">
                {result.belowMinLot
                  ? "0.00 (Too small)"
                  : result.suggestedLotSize.toFixed(2)}
              </p>
              <p className="text-[11px] text-zinc-500">
                Raw: {result.rawLotSize.toFixed(4)}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                Pip Value
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-zinc-100">
                ${result.pipValueAtSuggestedLot.toFixed(2)}/pip
              </p>
              <p className="text-[11px] text-zinc-500">
                ${result.pipValuePerStandardLot.toFixed(2)}/pip per 1.00 lot
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                Actual Risk After Rounding
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-zinc-100">
                ${result.actualRiskUsd.toFixed(2)}{" "}
                <span className="text-xs font-normal text-zinc-400">
                  ({result.actualRiskPercent.toFixed(2)}%)
                </span>
              </p>
            </div>
          </div>

          {result.warnings.length > 0 && (
            <div className="space-y-2">
              {result.warnings.map((warning) => (
                <div
                  key={warning}
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>{warning}</span>
                </div>
              ))}
            </div>
          )}

          {isNonUsdQuote && (
            <p className="text-xs text-zinc-400">
              Note: {normalizedSym} is quoted in {normalizedSym.slice(3)}, so
              pip value shown is in quote units. You can override{" "}
              <code className="text-zinc-300">risk_usd</code> on the trade form
              if your broker&apos;s USD conversion differs.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            {onApplyLotSize ? (
              <button
                type="button"
                disabled={result.belowMinLot || result.suggestedLotSize <= 0}
                onClick={handleUseLotSize}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {copiedNotice ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Applied {result.suggestedLotSize.toFixed(2)} lots
                  </>
                ) : (
                  <>Use this lot size ({result.suggestedLotSize.toFixed(2)})</>
                )}
              </button>
            ) : (
              <Link
                href={`/trades/new?${standaloneTradeQuery.toString()}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                Log Trade with this size
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-3.5 py-2.5 text-xs text-zinc-400">
          {result.error}
        </p>
      )}
    </div>
  );
}
