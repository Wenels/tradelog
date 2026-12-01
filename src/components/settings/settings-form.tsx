"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Globe,
  Loader2,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { PipSizeMap, UserSettingsRow } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_APP_TIMEZONE,
  DEFAULT_BREAKEVEN_USD,
  getSupportedIanaTimezones,
  isValidIanaTimezone,
  normalizeSymbol,
} from "@/lib/trading/calculations";

type SettingsFormProps = {
  userId: string;
  initialSettings: UserSettingsRow | null;
};

type PipRow = {
  symbol: string;
  pipSize: string;
};

const QUICK_TIMEZONES = [
  "Africa/Nairobi",
  "UTC",
  "Europe/London",
  "America/New_York",
] as const;

export function SettingsForm({ userId, initialSettings }: SettingsFormProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const supportedZones = useMemo(() => getSupportedIanaTimezones(), []);

  const [timezone, setTimezone] = useState(
    initialSettings?.timezone ?? DEFAULT_APP_TIMEZONE
  );
  const [breakevenThreshold, setBreakevenThreshold] = useState(
    String(initialSettings?.breakeven_threshold_usd ?? DEFAULT_BREAKEVEN_USD)
  );
  const [maxRiskPerTrade, setMaxRiskPerTrade] = useState(
    String(initialSettings?.max_risk_per_trade_usd ?? 50)
  );
  const [maxDailyLoss, setMaxDailyLoss] = useState(
    String(initialSettings?.max_daily_loss_usd ?? 100)
  );
  const [maxTradesPerDay, setMaxTradesPerDay] = useState(
    String(initialSettings?.max_trades_per_day ?? 3)
  );

  const initialPipMap: PipSizeMap = initialSettings?.pip_size_per_symbol ?? {
    XAUUSD: 0.1,
    EURUSD: 0.0001,
    GBPAUD: 0.0001,
  };
  const [pipRows, setPipRows] = useState<PipRow[]>(() =>
    Object.entries(initialPipMap).map(([symbol, pipSize]) => ({
      symbol,
      pipSize: String(pipSize),
    }))
  );

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const trimmedTz = timezone.trim();
  const tzValid = isValidIanaTimezone(trimmedTz);

  const tzCurrentTimePreview = useMemo(() => {
    if (!tzValid) return null;
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: trimmedTz,
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date());
    } catch {
      return null;
    }
  }, [trimmedTz, tzValid]);

  function detectBrowserTimezone() {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected && isValidIanaTimezone(detected)) {
        setTimezone(detected);
        setErrorMessage(null);
      }
    } catch {
      setErrorMessage("Could not detect browser timezone.");
    }
  }

  function updatePipRow(index: number, patch: Partial<PipRow>) {
    setPipRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, ...patch } : row))
    );
  }

  function addPipRow() {
    setPipRows((prev) => [...prev, { symbol: "", pipSize: "0.0001" }]);
  }

  function removePipRow(index: number) {
    setPipRows((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!tzValid) {
      setErrorMessage(
        `Invalid IANA timezone "${timezone}". Use a real IANA name such as Africa/Nairobi, Europe/London, America/New_York, or UTC.`
      );
      return;
    }

    const parsedBe = Number(breakevenThreshold);
    if (!Number.isFinite(parsedBe) || parsedBe < 0) {
      setErrorMessage("Breakeven threshold must be $0.00 or greater.");
      return;
    }

    const parsedMaxRisk = Number(maxRiskPerTrade);
    const parsedDailyLoss = Number(maxDailyLoss);
    const parsedMaxTrades = Number(maxTradesPerDay);

    if (!Number.isFinite(parsedMaxRisk) || parsedMaxRisk < 0) {
      setErrorMessage("Max risk per trade must be 0 or greater.");
      return;
    }
    if (!Number.isFinite(parsedDailyLoss) || parsedDailyLoss < 0) {
      setErrorMessage("Max daily loss must be 0 or greater.");
      return;
    }
    if (!Number.isInteger(parsedMaxTrades) || parsedMaxTrades < 1) {
      setErrorMessage("Max trades per day must be a whole number of at least 1.");
      return;
    }

    const nextPipMap: PipSizeMap = {};
    for (const row of pipRows) {
      const sym = normalizeSymbol(row.symbol);
      const val = Number(row.pipSize);
      if (!sym) continue;
      if (!Number.isFinite(val) || val <= 0) {
        setErrorMessage(`Pip size for ${sym} must be greater than 0.`);
        return;
      }
      nextPipMap[sym] = val;
    }

    if (Object.keys(nextPipMap).length === 0) {
      setErrorMessage("Keep at least one symbol pip size (e.g. XAUUSD = 0.1).");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("user_settings").upsert(
        {
          user_id: userId,
          timezone: trimmedTz,
          breakeven_threshold_usd: parsedBe,
          max_risk_per_trade_usd: parsedMaxRisk,
          max_daily_loss_usd: parsedDailyLoss,
          max_trades_per_day: parsedMaxTrades,
          pip_size_per_symbol: nextPipMap,
        },
        { onConflict: "user_id" }
      );

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setTimezone(trimmedTz);
      setSuccessMessage("Settings saved.");
      startTransition(() => {
        router.refresh();
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
          Settings
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Configure your local timezone, breakeven threshold, risk guardrails, and symbol pip definitions.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMessage}
        </div>
      )}

      {/* Timezone & Dashboard Metrics */}
      <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
        <div className="mb-4 flex items-center gap-2">
          <Globe className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Timezone &amp; Dashboard Rules
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="settings-timezone"
              className="block text-xs font-medium text-zinc-400"
            >
              Local Timezone (IANA Name)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="settings-timezone"
                type="text"
                list="iana-timezones-list"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder="Africa/Nairobi"
                className={`w-full rounded-lg border bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:outline-none ${
                  tzValid
                    ? "border-zinc-800 focus:border-emerald-500/60"
                    : "border-rose-500/60 focus:border-rose-400"
                }`}
              />
              <button
                type="button"
                onClick={detectBrowserTimezone}
                className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
              >
                Detect
              </button>
            </div>
            <datalist id="iana-timezones-list">
              {supportedZones.map((tz) => (
                <option key={tz} value={tz} />
              ))}
            </datalist>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_TIMEZONES.map((tz) => (
                <button
                  key={tz}
                  type="button"
                  onClick={() => setTimezone(tz)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                    trimmedTz === tz
                      ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                      : "bg-zinc-800/80 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tz}
                </button>
              ))}
            </div>

            {tzValid && tzCurrentTimePreview ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-400">
                <Clock className="h-3.5 w-3.5" />
                Valid IANA timezone · Local time: {tzCurrentTimePreview}
              </p>
            ) : (
              <p className="mt-2 text-xs text-rose-400">
                Not a valid IANA timezone name (use e.g. Africa/Nairobi, UTC, Europe/London — not UTC+3).
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="settings-be-threshold"
              className="block text-xs font-medium text-zinc-400"
            >
              Breakeven Threshold (USD)
            </label>
            <input
              id="settings-be-threshold"
              type="number"
              min="0"
              step="0.01"
              value={breakevenThreshold}
              onChange={(e) => setBreakevenThreshold(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
            <p className="mt-2 text-xs text-zinc-500">
              Closed trades with |Net P&amp;L| &le; ${Number(breakevenThreshold || 0).toFixed(2)}{" "}
              are classified as Breakeven, excluded from win rate, and shown separately.
            </p>
          </div>
        </div>
      </section>

      {/* Risk Guardrails */}
      <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Risk Guardrails
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="settings-max-risk"
              className="block text-xs font-medium text-zinc-400"
            >
              Max Risk / Trade (USD)
            </label>
            <input
              id="settings-max-risk"
              type="number"
              min="0"
              step="0.01"
              value={maxRiskPerTrade}
              onChange={(e) => setMaxRiskPerTrade(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="settings-max-daily-loss"
              className="block text-xs font-medium text-zinc-400"
            >
              Max Daily Loss (USD)
            </label>
            <input
              id="settings-max-daily-loss"
              type="number"
              min="0"
              step="0.01"
              value={maxDailyLoss}
              onChange={(e) => setMaxDailyLoss(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="settings-max-trades"
              className="block text-xs font-medium text-zinc-400"
            >
              Max Trades / Day
            </label>
            <input
              id="settings-max-trades"
              type="number"
              min="1"
              step="1"
              value={maxTradesPerDay}
              onChange={(e) => setMaxTradesPerDay(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Symbol Pip Sizes */}
      <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Pip Size per Symbol
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Fixed broker pip definition per instrument (XAUUSD = 0.1). Never changes automatically with account size.
            </p>
          </div>
          <button
            type="button"
            onClick={addPipRow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Symbol
          </button>
        </div>

        <div className="space-y-2.5">
          {pipRows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Symbol (e.g. XAUUSD)"
                value={row.symbol}
                onChange={(e) => updatePipRow(idx, { symbol: e.target.value.toUpperCase() })}
                className="w-40 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0.1"
                value={row.pipSize}
                onChange={(e) => updatePipRow(idx, { pipSize: e.target.value })}
                className="w-40 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => removePipRow(idx)}
                disabled={pipRows.length <= 1}
                aria-label={`Remove ${row.symbol || "row"}`}
                className="rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-800 hover:text-rose-400 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-zinc-500">
          Exness CSV import/export, custom mistake tags, and storage usage move in Phase 8.
        </p>
        <button
          type="submit"
          disabled={saving || !tzValid}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save Settings
        </button>
      </div>
    </form>
  );
}
