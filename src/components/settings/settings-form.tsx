"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Globe,
  HardDrive,
  Layers,
  ListChecks,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type {
  AccountRow,
  ChecklistConfigItem,
  PipSizeMap,
  UserSettingsRow,
} from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_CHECKLIST_ITEMS,
  DEFAULT_ENTRY_TYPES,
  DEFAULT_MISTAKE_TAGS,
  resolveChecklistItems,
  resolveEntryTypes,
} from "@/lib/supabase/ensure-user-settings";
import {
  createChecklistItemKey,
  DEFAULT_APP_TIMEZONE,
  DEFAULT_BREAKEVEN_USD,
  getSupportedIanaTimezones,
  isValidIanaTimezone,
  normalizeSymbol,
} from "@/lib/trading/calculations";
import { CsvImportExport } from "./csv-import-export";
import { CollapsibleSection } from "@/components/ui/collapsible-section";
import { setPersistedBooleans } from "@/lib/ui/use-persisted-state";

const SETTINGS_SECTION_KEYS = [
  "tradelog:settings:storage",
  "tradelog:settings:timezone",
  "tradelog:settings:guardrails",
  "tradelog:settings:pips",
  "tradelog:settings:entry-types",
  "tradelog:settings:checklist",
  "tradelog:settings:mistakes",
  "tradelog:settings:csv-export",
  "tradelog:settings:csv-import",
] as const;

const FREE_STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GB Supabase free tier

function formatStorageSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

type SettingsFormProps = {
  userId: string;
  initialSettings: UserSettingsRow | null;
  accounts: AccountRow[];
  activeAccountId: string | null;
  totalStorageBytes: number;
  screenshotCount: number;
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

export function SettingsForm({
  userId,
  initialSettings,
  accounts,
  activeAccountId,
  totalStorageBytes,
  screenshotCount,
}: SettingsFormProps) {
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
  const [mistakeTags, setMistakeTags] = useState<string[]>(
    initialSettings?.custom_mistake_tags?.length
      ? initialSettings.custom_mistake_tags
      : DEFAULT_MISTAKE_TAGS
  );
  const [newMistakeTag, setNewMistakeTag] = useState("");
  const [entryTypes, setEntryTypes] = useState<string[]>(() =>
    resolveEntryTypes(initialSettings?.custom_entry_types)
  );
  const [newEntryType, setNewEntryType] = useState("");
  const [checklistItemsConfig, setChecklistItemsConfig] = useState<
    ChecklistConfigItem[]
  >(() => resolveChecklistItems(initialSettings?.custom_checklist_items));
  const [newConfluenceLabel, setNewConfluenceLabel] = useState("");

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

  function addMistakeTag() {
    const trimmed = newMistakeTag.trim();
    if (!trimmed) return;
    if (!mistakeTags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setMistakeTags((prev) => [...prev, trimmed]);
    }
    setNewMistakeTag("");
  }

  function removeMistakeTag(tag: string) {
    setMistakeTags((prev) => prev.filter((t) => t !== tag));
  }

  function addEntryType() {
    const trimmed = newEntryType.trim();
    if (!trimmed) return;
    if (!entryTypes.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setEntryTypes((prev) => [...prev, trimmed]);
    }
    setNewEntryType("");
  }

  function removeEntryType(entry: string) {
    if (entryTypes.length <= 1) return;
    setEntryTypes((prev) => prev.filter((t) => t !== entry));
  }

  function addConfluenceItem() {
    const trimmed = newConfluenceLabel.trim();
    if (!trimmed) return;
    if (
      !checklistItemsConfig.some(
        (c) => c.label.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      const key = createChecklistItemKey(
        trimmed,
        checklistItemsConfig.map((c) => c.key)
      );
      setChecklistItemsConfig((prev) => [...prev, { key, label: trimmed }]);
    }
    setNewConfluenceLabel("");
  }

  function removeConfluenceItem(key: string) {
    if (checklistItemsConfig.length <= 1) return;
    setChecklistItemsConfig((prev) => prev.filter((c) => c.key !== key));
  }

  function updateConfluenceLabel(key: string, label: string) {
    setChecklistItemsConfig((prev) =>
      prev.map((c) => (c.key === key ? { ...c, label } : c))
    );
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

    const cleanedChecklist = checklistItemsConfig
      .map((item) => ({ key: item.key.trim(), label: item.label.trim() }))
      .filter((item) => item.key.length > 0 && item.label.length > 0);
    if (cleanedChecklist.length === 0) {
      setErrorMessage("Keep at least one pre-trade checklist confluence.");
      return;
    }
    if (entryTypes.length === 0) {
      setErrorMessage("Keep at least one 15M entry type.");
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
          custom_mistake_tags: mistakeTags,
          custom_entry_types: entryTypes,
          custom_checklist_items: cleanedChecklist,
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

  const storagePercent = Math.min(
    100,
    (totalStorageBytes / FREE_STORAGE_LIMIT_BYTES) * 100
  );
  const currentPipMapForCsv: PipSizeMap = useMemo(() => {
    const map: PipSizeMap = {};
    for (const r of pipRows) {
      const sym = normalizeSymbol(r.symbol);
      const val = Number(r.pipSize);
      if (sym && Number.isFinite(val) && val > 0) map[sym] = val;
    }
    return map;
  }, [pipRows]);

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
              Settings, Import &amp; Backup
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Configure your local timezone, breakeven threshold, risk guardrails, symbol pip sizes, custom mistake tags, and Exness CSV import/export.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const updates: Record<string, boolean> = {};
                for (const k of SETTINGS_SECTION_KEYS) updates[k] = true;
                setPersistedBooleans(updates);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" />
              Expand All
            </button>
            <button
              type="button"
              onClick={() => {
                const updates: Record<string, boolean> = {};
                for (const k of SETTINGS_SECTION_KEYS) updates[k] = false;
                setPersistedBooleans(updates);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              <ChevronsDownUp className="h-3.5 w-3.5" />
              Collapse All
            </button>
          </div>
        </div>

        {/* Storage Usage Indicator */}
        <CollapsibleSection
          title="Screenshot Storage Usage (Free 1 GB Bucket)"
          icon={<HardDrive className="h-4 w-4 text-sky-400" />}
          storageKey="tradelog:settings:storage"
          defaultOpen
          summary={
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {formatStorageSize(totalStorageBytes)} / 1.00 GB ({storagePercent.toFixed(1)}%)
            </span>
          }
        >
          <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
            <span>{screenshotCount} screenshot{screenshotCount === 1 ? "" : "s"} stored</span>
            <span className="font-mono text-zinc-300">
              {formatStorageSize(totalStorageBytes)} / 1.00 GB ({storagePercent.toFixed(1)}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all ${
                storagePercent >= 90
                  ? "bg-rose-500"
                  : storagePercent >= 70
                  ? "bg-amber-400"
                  : "bg-emerald-500"
              }`}
              style={{ width: `${Math.max(storagePercent, totalStorageBytes > 0 ? 1 : 0)}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-zinc-500">
            Uploads are automatically resized (&le; 1600px) and compressed as WebP to stay well within Supabase&apos;s 1 GB free tier.
          </p>
        </CollapsibleSection>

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
      <CollapsibleSection
        title="Timezone & Dashboard Rules"
        icon={<Globe className="h-4 w-4 text-emerald-400" />}
        storageKey="tradelog:settings:timezone"
        defaultOpen
        summary={
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
            {trimmedTz || "Invalid"} · BE &le; ${Number(breakevenThreshold || 0).toFixed(2)}
          </span>
        }
      >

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
      </CollapsibleSection>

      {/* Risk Guardrails */}
      <CollapsibleSection
        title="Risk Guardrails"
        icon={<ShieldAlert className="h-4 w-4 text-amber-400" />}
        storageKey="tradelog:settings:guardrails"
        defaultOpen
        summary={
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
            ${maxRiskPerTrade}/trade · -${maxDailyLoss}/day · {maxTradesPerDay} max
          </span>
        }
      >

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
      </CollapsibleSection>

      {/* Symbol Pip Sizes */}
      <CollapsibleSection
        title="Pip Size per Symbol"
        subtitle="Fixed broker pip definition per instrument (XAUUSD = 0.1). Never changes automatically with account size."
        storageKey="tradelog:settings:pips"
        defaultOpen
        summary={
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
            {pipRows.length} symbol{pipRows.length === 1 ? "" : "s"}
          </span>
        }
        headerActions={
          <button
            type="button"
            onClick={addPipRow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Symbol
          </button>
        }
      >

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
      </CollapsibleSection>

      {/* Custom 15M Entry Types */}
      <CollapsibleSection
        title="15M Entry Types (Custom Setups)"
        subtitle="Models available in Add/Edit Trade and tracked individually in Analytics"
        icon={<Layers className="h-4 w-4 text-sky-400" />}
        storageKey="tradelog:settings:entry-types"
        defaultOpen
        contentClassName="border-t border-zinc-800/70 p-5 space-y-4"
        summary={
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
            {entryTypes.length} setup{entryTypes.length === 1 ? "" : "s"}
          </span>
        }
        headerActions={
          <button
            type="button"
            onClick={() => setEntryTypes([...DEFAULT_ENTRY_TYPES])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        }
      >
        <div className="flex flex-wrap gap-1.5">
          {entryTypes.map((type) => (
            <span
              key={type}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-200"
            >
              {type}
              <button
                type="button"
                disabled={entryTypes.length <= 1}
                onClick={() => removeEntryType(type)}
                aria-label={`Remove ${type}`}
                className="text-sky-300/70 hover:text-sky-100 disabled:opacity-30"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newEntryType}
            onChange={(e) => setNewEntryType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addEntryType();
              }
            }}
            placeholder="Add custom entry type (e.g. Liquidity Sweep)..."
            className="w-72 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="button"
            onClick={addEntryType}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Entry Type
          </button>
        </div>
      </CollapsibleSection>

      {/* Pre-Trade Checklist Confluences */}
      <CollapsibleSection
        title="Pre-Trade Checklist Confluences"
        subtitle="Customize the checklist items required before taking a trade as your model evolves"
        icon={<ListChecks className="h-4 w-4 text-emerald-400" />}
        storageKey="tradelog:settings:checklist"
        defaultOpen
        contentClassName="border-t border-zinc-800/70 p-5 space-y-4"
        summary={
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
            {checklistItemsConfig.length} rule
            {checklistItemsConfig.length === 1 ? "" : "s"}
          </span>
        }
        headerActions={
          <button
            type="button"
            onClick={() =>
              setChecklistItemsConfig([...DEFAULT_CHECKLIST_ITEMS])
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        }
      >
        <div className="space-y-2">
          {checklistItemsConfig.map((item, idx) => (
            <div key={item.key} className="flex items-center gap-2">
              <span className="w-6 text-right font-mono text-xs text-zinc-500">
                {idx + 1}.
              </span>
              <input
                type="text"
                value={item.label}
                onChange={(e) =>
                  updateConfluenceLabel(item.key, e.target.value)
                }
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                disabled={checklistItemsConfig.length <= 1}
                onClick={() => removeConfluenceItem(item.key)}
                aria-label={`Remove ${item.label}`}
                className="rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-800 hover:text-rose-400 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newConfluenceLabel}
            onChange={(e) => setNewConfluenceLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addConfluenceItem();
              }
            }}
            placeholder="Add new confluence (e.g. News calendar clear)..."
            className="w-80 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="button"
            onClick={addConfluenceItem}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Confluence
          </button>
        </div>
      </CollapsibleSection>

      {/* Custom Mistake Tags */}
      <CollapsibleSection
        title="Custom Mistake Tags"
        subtitle="Used as quick-tag chips on Add/Edit Trade and linked to Weaknesses"
        icon={<Tag className="h-4 w-4 text-rose-400" />}
        storageKey="tradelog:settings:mistakes"
        defaultOpen
        contentClassName="border-t border-zinc-800/70 p-5 space-y-4"
        summary={
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
            {mistakeTags.length} tags
          </span>
        }
        headerActions={
          <button
            type="button"
            onClick={() => setMistakeTags(DEFAULT_MISTAKE_TAGS)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        }
      >

        <div className="flex flex-wrap gap-1.5">
          {mistakeTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-medium text-rose-200"
            >
              {tag}
              <button
                type="button"
                onClick={() => removeMistakeTag(tag)}
                aria-label={`Remove ${tag}`}
                className="text-rose-300/70 hover:text-rose-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newMistakeTag}
            onChange={(e) => setNewMistakeTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addMistakeTag();
              }
            }}
            placeholder="Add new mistake tag..."
            className="w-64 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="button"
            onClick={addMistakeTag}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Tag
          </button>
        </div>
      </CollapsibleSection>

      <div className="sticky bottom-14 z-20 flex items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-950/95 px-4 py-3 shadow-xl backdrop-blur lg:bottom-3">
        <span className="text-xs text-zinc-400">
          Timezone, risk limits, pip sizes &amp; tags
        </span>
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

      {/* Exness CSV Import & Visual PDF Report Export */}
      <CsvImportExport
        userId={userId}
        accounts={accounts}
        activeAccountId={activeAccountId}
        pipSizeMap={currentPipMapForCsv}
        userTimezone={tzValid ? trimmedTz : DEFAULT_APP_TIMEZONE}
        breakevenThresholdUsd={
          Number.isFinite(Number(breakevenThreshold)) &&
          Number(breakevenThreshold) >= 0
            ? Number(breakevenThreshold)
            : DEFAULT_BREAKEVEN_USD
        }
      />
    </div>
  );
}
