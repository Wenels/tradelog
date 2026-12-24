"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Loader2,
  Plus,
  Save,
  X,
} from "lucide-react";
import type {
  ChecklistConfigItem,
  ChecklistItems,
  Direction,
  EntryType,
  HtfBias,
  PipSizeMap,
  RuleToRememberRow,
  TradeInsert,
  TradeRow,
  TradingSession,
  WeaknessRow,
} from "@/types/database";
import type { AccountWithBalance } from "@/lib/accounts/account-balances";
import { createClient } from "@/lib/supabase/client";
import {
  calculateGrossPnlUsd,
  calculatePlannedRR,
  calculateRiskPercent,
  calculateRiskUsdFromLot,
  calculateRMultiple,
  calculateSlPips,
  calculateTpPips,
  createChecklistItemKey,
  DEFAULT_APP_TIMEZONE,
  DEFAULT_BREAKEVEN_USD,
  EMOTIONS_AFTER_OPTIONS,
  EMOTIONS_BEFORE_OPTIONS,
  evaluateAccountGuardrails,
  formatChecklistItemLabel,
  getPipSize,
  MENTAL_STATE_LABELS,
  normalizeSymbol,
  type DashboardTradeInput,
} from "@/lib/trading/calculations";
import {
  DEFAULT_CHECKLIST_ITEMS,
  DEFAULT_ENTRY_TYPES,
  DEFAULT_MISTAKE_TAGS,
} from "@/lib/supabase/ensure-user-settings";
import { PositionSizeCalculator } from "@/components/calculator/position-size-calculator";
import { GuardrailBanners } from "@/components/dashboard/guardrails-and-reminders";
import { CollapsibleSection } from "@/components/ui/collapsible-section";
import { setPersistedBooleans } from "@/lib/ui/use-persisted-state";

const FORM_SECTION_KEYS = [
  "tradelog:form:details",
  "tradelog:form:context",
  "tradelog:form:management",
  "tradelog:form:checklist",
  "tradelog:form:psychology",
  "tradelog:form:notes",
] as const;

const COMMON_SYMBOLS = ["XAUUSD", "EURUSD", "GBPAUD"] as const;
const SESSIONS: TradingSession[] = ["Asia", "London", "New York"];

function toLocalDateTimeInput(isoString: string | null | undefined): string {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoOrNull(localDateTime: string): string | null {
  if (!localDateTime.trim()) return null;
  const parsed = new Date(localDateTime);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function parseOptionalNumber(raw: string): number | null {
  if (!raw.trim()) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

type TradeFormPrefill = {
  symbol?: string;
  entry?: string;
  sl?: string;
  lot?: string;
};

type TradeFormProps = {
  mode: "create" | "edit";
  userId?: string;
  accounts: AccountWithBalance[];
  defaultAccountId: string | null;
  pipSizeMap: PipSizeMap;
  maxRiskPerTradeUsd: number;
  maxDailyLossUsd?: number;
  maxTradesPerDay?: number;
  timezone?: string;
  breakevenThresholdUsd?: number;
  availableMistakeTags?: string[];
  availableEntryTypes?: string[];
  availableChecklistItems?: ChecklistConfigItem[];
  topRules?: RuleToRememberRow[];
  topWeakness?: WeaknessRow | null;
  guardrailTrades?: Array<DashboardTradeInput & { account_id: string }>;
  initialTrade?: TradeRow;
  prefill?: TradeFormPrefill;
};

export function TradeForm({
  mode,
  userId,
  accounts,
  defaultAccountId,
  pipSizeMap,
  maxRiskPerTradeUsd,
  maxDailyLossUsd = 100,
  maxTradesPerDay = 3,
  timezone = DEFAULT_APP_TIMEZONE,
  breakevenThresholdUsd = DEFAULT_BREAKEVEN_USD,
  availableMistakeTags,
  availableEntryTypes,
  availableChecklistItems,
  topRules = [],
  topWeakness = null,
  guardrailTrades = [],
  initialTrade,
  prefill,
}: TradeFormProps) {
  const router = useRouter();
  const [showCalculator, setShowCalculator] = useState(
    mode === "create" && !prefill?.lot
  );

  const [accountId, setAccountId] = useState<string>(
    initialTrade?.account_id ??
      defaultAccountId ??
      accounts.find((a) => !a.is_archived)?.id ??
      accounts[0]?.id ??
      ""
  );
  const [symbol, setSymbol] = useState<string>(
    initialTrade?.symbol ?? prefill?.symbol ?? "XAUUSD"
  );
  const [direction, setDirection] = useState<Direction>(
    initialTrade?.direction ?? "buy"
  );
  const [lotSizeInput, setLotSizeInput] = useState<string>(
    initialTrade ? String(initialTrade.lot_size) : (prefill?.lot ?? "0.02")
  );
  const [openTime, setOpenTime] = useState<string>(() =>
    initialTrade
      ? toLocalDateTimeInput(initialTrade.open_time)
      : toLocalDateTimeInput(null)
  );
  const [closeTime, setCloseTime] = useState<string>(() =>
    initialTrade?.close_time
      ? toLocalDateTimeInput(initialTrade.close_time)
      : ""
  );
  const [entryPriceInput, setEntryPriceInput] = useState<string>(
    initialTrade ? String(initialTrade.entry_price) : (prefill?.entry ?? "")
  );
  const [stopLossInput, setStopLossInput] = useState<string>(
    initialTrade?.stop_loss != null
      ? String(initialTrade.stop_loss)
      : (prefill?.sl ?? "")
  );
  const [takeProfitInput, setTakeProfitInput] = useState<string>(
    initialTrade?.take_profit != null ? String(initialTrade.take_profit) : ""
  );
  const [exitPriceInput, setExitPriceInput] = useState<string>(
    initialTrade?.exit_price != null ? String(initialTrade.exit_price) : ""
  );
  const [pnlUsdInput, setPnlUsdInput] = useState<string>(
    initialTrade?.pnl_usd != null ? String(initialTrade.pnl_usd) : ""
  );
  const [pnlManuallyEdited, setPnlManuallyEdited] = useState<boolean>(
    initialTrade?.pnl_usd != null
  );

  const [overrideRiskUsd, setOverrideRiskUsd] = useState<boolean>(false);
  const [customRiskUsdInput, setCustomRiskUsdInput] = useState<string>(
    initialTrade?.risk_usd != null ? String(initialTrade.risk_usd) : ""
  );

  // Required system context on manual form
  const [session, setSession] = useState<TradingSession | "">(
    initialTrade?.session ?? "London"
  );
  const [htfBias, setHtfBias] = useState<HtfBias | "">(
    initialTrade?.htf_bias ?? "bullish"
  );
  const [entryTypeOptions, setEntryTypeOptions] = useState<string[]>(() => {
    const base = availableEntryTypes?.length
      ? availableEntryTypes
      : DEFAULT_ENTRY_TYPES;
    if (
      initialTrade?.entry_type &&
      !base.some(
        (t) => t.toLowerCase() === initialTrade.entry_type!.toLowerCase()
      )
    ) {
      return [...base, initialTrade.entry_type];
    }
    return base;
  });
  const [entryType, setEntryType] = useState<EntryType | "">(
    initialTrade?.entry_type ?? entryTypeOptions[0] ?? "FVG"
  );
  const [showCustomEntryInput, setShowCustomEntryInput] = useState(false);
  const [customEntryTypeInput, setCustomEntryTypeInput] = useState("");
  const [savingCustomEntryType, setSavingCustomEntryType] = useState(false);
  const [biasFlipRecent, setBiasFlipRecent] = useState<boolean>(
    initialTrade?.bias_flip_recent ?? false
  );
  const [zoneCorrect, setZoneCorrect] = useState<boolean>(
    initialTrade?.zone_correct ?? false
  );
  const [liquidityTarget, setLiquidityTarget] = useState<boolean>(
    initialTrade?.liquidity_target ?? false
  );

  // Management
  const [beHit, setBeHit] = useState<boolean>(initialTrade?.be_hit ?? false);
  const [partialTaken, setPartialTaken] = useState<boolean>(
    initialTrade?.partial_taken ?? false
  );
  const [reachedTpAfterExit, setReachedTpAfterExit] = useState<boolean>(
    initialTrade?.reached_tp_after_exit ?? false
  );

  // Pre-trade checklist & plan adherence
  const [checklistFields, setChecklistFields] = useState<ChecklistConfigItem[]>(
    () => {
      const base = availableChecklistItems?.length
        ? availableChecklistItems
        : DEFAULT_CHECKLIST_ITEMS;
      const merged = [...base];
      if (initialTrade?.checklist_items) {
        for (const existingKey of Object.keys(initialTrade.checklist_items)) {
          if (!merged.some((item) => item.key === existingKey)) {
            merged.push({
              key: existingKey,
              label: formatChecklistItemLabel(existingKey, merged),
            });
          }
        }
      }
      return merged;
    }
  );
  const [newConfluenceInput, setNewConfluenceInput] = useState("");
  const [savingConfluence, setSavingConfluence] = useState(false);
  const [confluenceFeedback, setConfluenceFeedback] = useState<string | null>(
    null
  );
  const [checklistItems, setChecklistItems] = useState<ChecklistItems>(() => {
    const initial: ChecklistItems = { ...(initialTrade?.checklist_items ?? {}) };
    return initial;
  });
  const [followedPlan, setFollowedPlan] = useState<boolean>(
    initialTrade?.followed_plan ?? true
  );
  const [mentalStateBefore, setMentalStateBefore] = useState<number | null>(
    initialTrade?.mental_state_before ?? null
  );
  const [emotionTagsBefore, setEmotionTagsBefore] = useState<string[]>(
    initialTrade?.emotion_tags_before ?? []
  );
  const [emotionTagsAfter, setEmotionTagsAfter] = useState<string[]>(
    initialTrade?.emotion_tags_after ?? []
  );
  const [whatIFeltDuring, setWhatIFeltDuring] = useState<string>(
    initialTrade?.what_i_felt_during ?? ""
  );
  const [mistakeTags, setMistakeTags] = useState<string[]>(
    initialTrade?.mistake_tags ?? []
  );
  const [mistakeOptions, setMistakeOptions] = useState<string[]>(() =>
    Array.from(
      new Set([
        ...(availableMistakeTags ?? DEFAULT_MISTAKE_TAGS),
        ...(initialTrade?.mistake_tags ?? []),
      ])
    )
  );
  const [customMistakeInput, setCustomMistakeInput] = useState<string>("");
  const [mistakeExplanation, setMistakeExplanation] = useState<string>(
    initialTrade?.mistake_explanation ?? ""
  );
  const [lessonLearned, setLessonLearned] = useState<string>(
    initialTrade?.lesson_learned ?? ""
  );
  const [notes, setNotes] = useState<string>(initialTrade?.notes ?? "");

  const [saving, setSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedAccount =
    accounts.find((acc) => acc.id === accountId) ?? accounts[0] ?? null;
  const accountBalance = selectedAccount?.current_balance ?? 1000;
  const pipSize = getPipSize(symbol, pipSizeMap);

  const guardrails = useMemo(() => {
    if (mode !== "create" || !accountId || guardrailTrades.length === 0) {
      return null;
    }
    const scoped = guardrailTrades.filter((t) => t.account_id === accountId);
    return evaluateAccountGuardrails(scoped, {
      timezone,
      breakevenThresholdUsd,
      maxRiskPerTradeUsd,
      maxDailyLossUsd,
      maxTradesPerDay,
      includeSample: false,
    });
  }, [
    mode,
    accountId,
    guardrailTrades,
    timezone,
    breakevenThresholdUsd,
    maxRiskPerTradeUsd,
    maxDailyLossUsd,
    maxTradesPerDay,
  ]);

  const calculations = useMemo(() => {
    const entry = parseOptionalNumber(entryPriceInput);
    const sl = parseOptionalNumber(stopLossInput);
    const tp = parseOptionalNumber(takeProfitInput);
    const lot = parseOptionalNumber(lotSizeInput);
    const pnl = parseOptionalNumber(pnlUsdInput);

    const exit = parseOptionalNumber(exitPriceInput);

    const slPips = calculateSlPips(entry, sl, pipSize);
    const tpPips = calculateTpPips(entry, tp, pipSize);
    const plannedRR = calculatePlannedRR(slPips, tpPips);
    const estimatedPnlUsd = calculateGrossPnlUsd({
      symbol,
      direction,
      lotSize: lot,
      entryPrice: entry,
      exitPrice: exit,
    });

    const pnlMismatchWarning =
      pnl != null &&
      estimatedPnlUsd != null &&
      Math.abs(pnl - estimatedPnlUsd) > Math.max(5, Math.abs(estimatedPnlUsd) * 0.25);

    const autoRiskUsd =
      lot != null && lot > 0 && slPips != null && slPips > 0
        ? calculateRiskUsdFromLot({
            lotSize: lot,
            slPips,
            symbol,
            pipSize,
          })
        : null;

    const customRisk = parseOptionalNumber(customRiskUsdInput);
    const effectiveRiskUsd = overrideRiskUsd ? customRisk : autoRiskUsd;

    const actualRiskPercent = calculateRiskPercent(
      effectiveRiskUsd,
      accountBalance
    );
    const rMultiple = calculateRMultiple(pnl, effectiveRiskUsd);

    const slWrongSide =
      entry != null &&
      sl != null &&
      ((direction === "buy" && sl >= entry) ||
        (direction === "sell" && sl <= entry));

    const againstHtfBias =
      (htfBias === "bullish" && direction === "sell") ||
      (htfBias === "bearish" && direction === "buy");

    return {
      slPips,
      tpPips,
      plannedRR,
      estimatedPnlUsd,
      pnlMismatchWarning,
      autoRiskUsd,
      effectiveRiskUsd,
      actualRiskPercent,
      rMultiple,
      slWrongSide,
      againstHtfBias,
    };
  }, [
    entryPriceInput,
    stopLossInput,
    takeProfitInput,
    exitPriceInput,
    lotSizeInput,
    pnlUsdInput,
    pipSize,
    symbol,
    overrideRiskUsd,
    customRiskUsdInput,
    accountBalance,
    direction,
    htfBias,
  ]);

  const checkedCount = checklistFields.filter((f) =>
    Boolean(checklistItems[f.key])
  ).length;
  const checklistPassed =
    checklistFields.length > 0 && checkedCount === checklistFields.length;

  function syncAutoPnl(overrides: {
    symbol?: string;
    direction?: Direction;
    lotSizeInput?: string;
    entryPriceInput?: string;
    exitPriceInput?: string;
  }) {
    const nextExit = overrides.exitPriceInput ?? exitPriceInput;
    if (nextExit.trim() && !closeTime.trim()) {
      const nowLocal = toLocalDateTimeInput(null);
      setCloseTime(openTime && nowLocal < openTime ? openTime : nowLocal);
    }
    if (pnlManuallyEdited) return;
    const est = calculateGrossPnlUsd({
      symbol: overrides.symbol ?? symbol,
      direction: overrides.direction ?? direction,
      lotSize: parseOptionalNumber(overrides.lotSizeInput ?? lotSizeInput),
      entryPrice: parseOptionalNumber(overrides.entryPriceInput ?? entryPriceInput),
      exitPrice: parseOptionalNumber(nextExit),
    });
    setPnlUsdInput(est != null ? String(est) : "");
  }

  function autoFillCloseTimeIfClosed() {
    if (!closeTime.trim()) {
      const nowLocal = toLocalDateTimeInput(null);
      setCloseTime(openTime && nowLocal < openTime ? openTime : nowLocal);
    }
  }

  function toggleTag(
    tag: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) {
    setter((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  }

  function handleAddCustomMistakeTag() {
    const trimmed = customMistakeInput.trim();
    if (!trimmed) return;
    if (!mistakeOptions.includes(trimmed)) {
      setMistakeOptions((prev) => [...prev, trimmed]);
    }
    if (!mistakeTags.includes(trimmed)) {
      setMistakeTags((prev) => [...prev, trimmed]);
    }
    setCustomMistakeInput("");
  }

  function toggleChecklistItem(key: string) {
    setChecklistItems((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function setAllChecklistItems(checked: boolean) {
    setChecklistItems((prev) => {
      const next: ChecklistItems = { ...prev };
      for (const field of checklistFields) {
        next[field.key] = checked;
      }
      return next;
    });
  }

  async function handleAddCustomEntryType() {
    const trimmed = customEntryTypeInput.trim();
    if (!trimmed) return;

    const existingMatch = entryTypeOptions.find(
      (opt) => opt.toLowerCase() === trimmed.toLowerCase()
    );
    if (existingMatch) {
      setEntryType(existingMatch);
      setCustomEntryTypeInput("");
      setShowCustomEntryInput(false);
      return;
    }

    const updated = [...entryTypeOptions, trimmed];
    setEntryTypeOptions(updated);
    setEntryType(trimmed);
    setCustomEntryTypeInput("");
    setShowCustomEntryInput(false);

    if (userId) {
      setSavingCustomEntryType(true);
      try {
        const supabase = createClient();
        await supabase
          .from("user_settings")
          .update({ custom_entry_types: updated })
          .eq("user_id", userId);
      } finally {
        setSavingCustomEntryType(false);
      }
    }
  }

  async function handleAddCustomConfluence() {
    const trimmed = newConfluenceInput.trim();
    if (!trimmed) return;

    const duplicate = checklistFields.find(
      (item) => item.label.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setChecklistItems((prev) => ({ ...prev, [duplicate.key]: true }));
      setNewConfluenceInput("");
      setConfluenceFeedback(`"${duplicate.label}" is already in your checklist.`);
      return;
    }

    const newKey = createChecklistItemKey(
      trimmed,
      checklistFields.map((f) => f.key)
    );
    const updatedFields: ChecklistConfigItem[] = [
      ...checklistFields,
      { key: newKey, label: trimmed },
    ];
    setChecklistFields(updatedFields);
    setChecklistItems((prev) => ({ ...prev, [newKey]: true }));
    setNewConfluenceInput("");
    setConfluenceFeedback(
      userId
        ? `Added "${trimmed}" and saved to your model.`
        : `Added "${trimmed}" to this trade.`
    );

    if (userId) {
      setSavingConfluence(true);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from("user_settings")
          .update({ custom_checklist_items: updatedFields })
          .eq("user_id", userId);
        if (error) {
          setConfluenceFeedback(
            `Added for this trade (could not sync default settings: ${error.message}).`
          );
        }
      } finally {
        setSavingConfluence(false);
      }
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!accountId) {
      setErrorMessage("Please select or create a trading account first.");
      return;
    }

    const normalizedSym = normalizeSymbol(symbol);
    const lot = parseOptionalNumber(lotSizeInput);
    const entry = parseOptionalNumber(entryPriceInput);
    const sl = parseOptionalNumber(stopLossInput);
    const tp = parseOptionalNumber(takeProfitInput);
    const exit = parseOptionalNumber(exitPriceInput);
    const pnl = parseOptionalNumber(pnlUsdInput);
    const openIso = toIsoOrNull(openTime);
    const rawCloseIso = toIsoOrNull(closeTime);
    const closeIso =
      rawCloseIso ?? (pnl != null || exit != null ? openIso : null);

    if (!normalizedSym) {
      setPersistedBooleans({ "tradelog:form:details": true });
      setErrorMessage("Symbol is required.");
      return;
    }
    if (lot == null || lot <= 0) {
      setPersistedBooleans({ "tradelog:form:details": true });
      setErrorMessage("Lot size must be greater than 0.");
      return;
    }
    if (!openIso) {
      setPersistedBooleans({ "tradelog:form:details": true });
      setErrorMessage("Valid open time is required.");
      return;
    }
    if (entry == null || entry <= 0) {
      setPersistedBooleans({ "tradelog:form:details": true });
      setErrorMessage("Entry price is required.");
      return;
    }
    if (sl == null || sl <= 0) {
      setPersistedBooleans({ "tradelog:form:details": true });
      setErrorMessage(
        "Stop loss is required on manual trade entries (CSV imports may omit it)."
      );
      return;
    }
    if (!session || !htfBias || !entryType) {
      setPersistedBooleans({ "tradelog:form:context": true });
      setErrorMessage(
        "Session, 4H Bias, and Entry Type are all required on manual trade entries."
      );
      return;
    }
    if (closeIso && new Date(closeIso).getTime() < new Date(openIso).getTime()) {
      setPersistedBooleans({ "tradelog:form:details": true });
      setErrorMessage("Close time cannot be earlier than open time.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const payload: TradeInsert = {
        account_id: accountId,
        symbol: normalizedSym,
        direction,
        lot_size: lot,
        open_time: openIso,
        close_time: closeIso,
        entry_price: entry,
        exit_price: exit,
        stop_loss: sl,
        take_profit: tp,
        pnl_usd: pnl,
        sl_pips: calculations.slPips,
        tp_pips: calculations.tpPips,
        risk_usd: calculations.effectiveRiskUsd,
        r_multiple: calculations.rMultiple,
        session,
        htf_bias: htfBias,
        bias_flip_recent: biasFlipRecent,
        entry_type: entryType,
        zone_correct: zoneCorrect,
        liquidity_target: liquidityTarget,
        be_hit: beHit,
        partial_taken: partialTaken,
        reached_tp_after_exit: reachedTpAfterExit,
        checklist_passed: checklistPassed,
        checklist_items: checklistItems,
        followed_plan: followedPlan,
        mental_state_before: mentalStateBefore,
        emotion_tags_before: emotionTagsBefore,
        emotion_tags_after: emotionTagsAfter,
        what_i_felt_during: whatIFeltDuring.trim()
          ? whatIFeltDuring.trim()
          : null,
        mistake_tags: mistakeTags,
        mistake_explanation: mistakeExplanation.trim()
          ? mistakeExplanation.trim()
          : null,
        lesson_learned: lessonLearned.trim() ? lessonLearned.trim() : null,
        notes: notes.trim() ? notes.trim() : null,
      };

      if (mode === "create") {
        const { data, error } = await supabase
          .from("trades")
          .insert(payload)
          .select("id")
          .single();

        if (error) {
          setErrorMessage(error.message);
          return;
        }

        router.push(`/trades/${data.id}`);
        router.refresh();
        return;
      }

      if (!initialTrade) {
        setErrorMessage("Missing trade record to update.");
        return;
      }

      const { error } = await supabase
        .from("trades")
        .update(payload)
        .eq("id", initialTrade.id);

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      router.push(`/trades/${initialTrade.id}`);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save trade."
      );
    } finally {
      setSaving(false);
    }
  }

  if (accounts.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center">
        <h2 className="text-base font-semibold text-zinc-100">
          Create a Trading Account First
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Trades must belong to a Demo or Live account so demo history stays
          isolated.
        </p>
        <Link
          href="/accounts"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          Go to Accounts
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            {mode === "create" ? "Log Trade" : "Edit Trade"}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {selectedAccount
              ? `${selectedAccount.name} (${selectedAccount.type.toUpperCase()}) · Current balance: $${accountBalance.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : "Record execution, structural context, and checklist adherence."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const updates: Record<string, boolean> = {};
              for (const k of FORM_SECTION_KEYS) updates[k] = true;
              setPersistedBooleans(updates);
            }}
            title="Expand all form sections"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Expand All</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const updates: Record<string, boolean> = {};
              for (const k of FORM_SECTION_KEYS) updates[k] = false;
              setPersistedBooleans(updates);
            }}
            title="Collapse all form sections"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Collapse All</span>
          </button>
          <Link
            href={
              mode === "edit" && initialTrade
                ? `/trades/${initialTrade.id}`
                : "/trades"
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Cancel
          </Link>
        </div>
      </div>

      {/* Cooldown & Risk Guardrail Banners (live for selected account) */}
      {guardrails && (
        <GuardrailBanners
          guardrails={guardrails}
          maxRiskPerTradeUsd={maxRiskPerTradeUsd}
          maxDailyLossUsd={maxDailyLossUsd}
          maxTradesPerDay={maxTradesPerDay}
        />
      )}

      {/* Collapsible embedded Position Size Calculator */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setShowCalculator((prev) => !prev)}
          className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-left text-sm font-medium text-zinc-200 transition hover:border-zinc-700"
        >
          <span>
            Position Size Calculator{" "}
            <span className="ml-2 text-xs font-normal text-zinc-400">
              (Synced with {normalizeSymbol(symbol) || "symbol"} entry &amp; SL)
            </span>
          </span>
          {showCalculator ? (
            <ChevronUp className="h-4 w-4 text-zinc-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-zinc-400" />
          )}
        </button>

        {showCalculator && (
          <PositionSizeCalculator
            embedded
            initialBalance={accountBalance}
            pipSizeMap={pipSizeMap}
            maxRiskPerTradeUsd={maxRiskPerTradeUsd}
            symbol={symbol}
            entryPrice={entryPriceInput}
            stopLoss={stopLossInput}
            onSymbolChange={(next) => setSymbol(next)}
            onEntryPriceChange={(next) => setEntryPriceInput(next)}
            onStopLossChange={(next) => setStopLossInput(next)}
            onApplyLotSize={(lot) => {
              setLotSizeInput(lot.toFixed(2));
              setOverrideRiskUsd(false);
            }}
          />
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Trade Details */}
        <CollapsibleSection
          title="1. Trade Details"
          storageKey="tradelog:form:details"
          defaultOpen
          summary={
            <>
              <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                {normalizeSymbol(symbol) || "SYMBOL"} · {direction.toUpperCase()} · {lotSizeInput || "0"} lots
              </span>
              {calculations.rMultiple != null && (
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    calculations.rMultiple > 0
                      ? "bg-emerald-500/15 text-emerald-300"
                      : calculations.rMultiple < 0
                      ? "bg-rose-500/15 text-rose-300"
                      : "bg-zinc-800 text-zinc-300"
                  }`}
                >
                  {calculations.rMultiple > 0 ? "+" : ""}
                  {calculations.rMultiple.toFixed(2)}R
                </span>
              )}
            </>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="trade-account"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Account
              </label>
              <select
                id="trade-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              >
                {accounts
                  .filter((a) => !a.is_archived || a.id === accountId)
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      [{acc.type.toUpperCase()}] {acc.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="trade-symbol"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Symbol
              </label>
              <div className="flex gap-1.5">
                <input
                  id="trade-symbol"
                  type="text"
                  required
                  value={symbol}
                  onChange={(e) => setSymbol(normalizeSymbol(e.target.value))}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm uppercase text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                />
                {COMMON_SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setSymbol(sym)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                      normalizeSymbol(symbol) === sym
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {sym.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-zinc-400">
                Direction
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDirection("buy");
                    syncAutoPnl({ direction: "buy" });
                  }}
                  className={`rounded-lg border py-2 text-sm font-semibold transition ${
                    direction === "buy"
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  BUY
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirection("sell");
                    syncAutoPnl({ direction: "sell" });
                  }}
                  className={`rounded-lg border py-2 text-sm font-semibold transition ${
                    direction === "sell"
                      ? "border-rose-500/60 bg-rose-500/15 text-rose-300"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  SELL
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="trade-lot"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Lot Size
              </label>
              <input
                id="trade-lot"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={lotSizeInput}
                onChange={(e) => {
                  const next = e.target.value;
                  setLotSizeInput(next);
                  syncAutoPnl({ lotSizeInput: next });
                }}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="trade-entry"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Entry Price *
              </label>
              <input
                id="trade-entry"
                type="number"
                step="any"
                required
                value={entryPriceInput}
                onChange={(e) => {
                  const next = e.target.value;
                  setEntryPriceInput(next);
                  syncAutoPnl({ entryPriceInput: next });
                }}
                placeholder="2650.00"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="trade-sl"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Stop Loss *
              </label>
              <input
                id="trade-sl"
                type="number"
                step="any"
                required
                value={stopLossInput}
                onChange={(e) => setStopLossInput(e.target.value)}
                placeholder="2645.00"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="trade-tp"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Take Profit
              </label>
              <input
                id="trade-tp"
                type="number"
                step="any"
                value={takeProfitInput}
                onChange={(e) => setTakeProfitInput(e.target.value)}
                placeholder="2670.00"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="trade-exit"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Exit Price (if closed)
              </label>
              <input
                id="trade-exit"
                type="number"
                step="any"
                value={exitPriceInput}
                onChange={(e) => {
                  const nextExit = e.target.value;
                  setExitPriceInput(nextExit);
                  syncAutoPnl({ exitPriceInput: nextExit });
                }}
                placeholder="Leave blank if open"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="trade-open-time"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Open Time *
              </label>
              <input
                id="trade-open-time"
                type="datetime-local"
                required
                value={openTime}
                onChange={(e) => setOpenTime(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-400">
                <label htmlFor="trade-close-time">Close Time (if closed)</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCloseTime(toLocalDateTimeInput(null))}
                    className="font-mono text-[11px] text-emerald-400 hover:text-emerald-300"
                  >
                    Now
                  </button>
                  {closeTime && (
                    <button
                      type="button"
                      onClick={() => setCloseTime("")}
                      className="font-mono text-[11px] text-zinc-500 hover:text-zinc-300"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <input
                id="trade-close-time"
                type="datetime-local"
                value={closeTime}
                onChange={(e) => setCloseTime(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-400">
                <label htmlFor="trade-pnl">
                  Net P&amp;L ($ incl. swap/comm)
                </label>
                {calculations.estimatedPnlUsd != null && (
                  <button
                    type="button"
                    onClick={() => {
                      setPnlUsdInput(String(calculations.estimatedPnlUsd));
                      setPnlManuallyEdited(false);
                    }}
                    className="font-mono text-emerald-400 hover:text-emerald-300"
                  >
                    Use{" "}
                    {calculations.estimatedPnlUsd > 0
                      ? "+"
                      : calculations.estimatedPnlUsd < 0
                      ? "-"
                      : ""}
                    ${Math.abs(calculations.estimatedPnlUsd).toFixed(2)}
                  </button>
                )}
              </div>
              <input
                id="trade-pnl"
                type="number"
                step="0.01"
                value={pnlUsdInput}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setPnlUsdInput(nextVal);
                  setPnlManuallyEdited(nextVal.trim().length > 0);
                  if (nextVal.trim().length > 0) {
                    autoFillCloseTimeIfClosed();
                  }
                }}
                placeholder="Leave blank if open"
                className={`w-full rounded-lg border bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none ${
                  calculations.pnlMismatchWarning
                    ? "border-amber-500/60 focus:border-amber-400"
                    : "border-zinc-800 focus:border-emerald-500/60"
                }`}
              />
              {calculations.pnlMismatchWarning &&
                calculations.estimatedPnlUsd != null && (
                  <p className="mt-1 text-[11px] text-amber-300">
                    Exit price estimates{" "}
                    {calculations.estimatedPnlUsd > 0
                      ? "+"
                      : calculations.estimatedPnlUsd < 0
                      ? "-"
                      : ""}
                    ${Math.abs(calculations.estimatedPnlUsd).toFixed(2)} gross (differs
                    from ${pnlUsdInput}). Click &ldquo;Use&rdquo; above if that was a typo.
                  </p>
                )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-400">
                <span>Risk ($)</span>
                <button
                  type="button"
                  onClick={() => {
                    if (!overrideRiskUsd && calculations.autoRiskUsd != null) {
                      setCustomRiskUsdInput(String(calculations.autoRiskUsd));
                    }
                    setOverrideRiskUsd((prev) => !prev);
                  }}
                  className="text-emerald-400 hover:text-emerald-300"
                >
                  {overrideRiskUsd ? "Use auto" : "Override $"}
                </button>
              </div>
              {overrideRiskUsd ? (
                <input
                  aria-label="Override dollar risk"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={customRiskUsdInput}
                  onChange={(e) => setCustomRiskUsdInput(e.target.value)}
                  className="w-full rounded-lg border border-amber-500/50 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 focus:outline-none"
                />
              ) : (
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-3 py-2 font-mono text-sm text-zinc-200">
                  {calculations.autoRiskUsd != null
                    ? `$${calculations.autoRiskUsd.toFixed(2)}`
                    : "—"}
                </div>
              )}
            </div>
          </div>

          {/* Read-only live calculation bar */}
          <div className="mt-4 grid gap-3 rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="block text-[11px] uppercase tracking-wider text-zinc-500">
                SL Distance
              </span>
              <span className="font-mono text-sm font-semibold text-zinc-100">
                {calculations.slPips != null
                  ? `${calculations.slPips} pips`
                  : "—"}
              </span>
              <span className="ml-1.5 text-[11px] text-zinc-500">
                (pip size: {pipSize})
              </span>
            </div>

            <div>
              <span className="block text-[11px] uppercase tracking-wider text-zinc-500">
                TP Distance &amp; Planned R:R
              </span>
              <span className="font-mono text-sm font-semibold text-zinc-100">
                {calculations.tpPips != null
                  ? `${calculations.tpPips} pips`
                  : "—"}
              </span>
              {calculations.plannedRR != null && (
                <span className="ml-2 font-mono text-xs text-emerald-400">
                  1 : {calculations.plannedRR}
                </span>
              )}
            </div>

            <div>
              <span className="block text-[11px] uppercase tracking-wider text-zinc-500">
                Actual Risk % of Balance
              </span>
              <span className="font-mono text-sm font-semibold text-zinc-100">
                {calculations.actualRiskPercent != null
                  ? `${calculations.actualRiskPercent.toFixed(2)}%`
                  : "—"}
              </span>
            </div>

            <div>
              <span className="block text-[11px] uppercase tracking-wider text-zinc-500">
                R-Multiple (Net P&amp;L / Risk)
              </span>
              <span
                className={`font-mono text-sm font-bold ${
                  calculations.rMultiple == null
                    ? "text-zinc-400"
                    : calculations.rMultiple > 0
                      ? "text-emerald-400"
                      : calculations.rMultiple < 0
                        ? "text-rose-400"
                        : "text-zinc-200"
                }`}
              >
                {calculations.rMultiple != null
                  ? `${calculations.rMultiple > 0 ? "+" : ""}${calculations.rMultiple.toFixed(2)}R`
                  : "Open / Pending"}
              </span>
            </div>
          </div>

          {calculations.slWrongSide && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Stop loss is on the wrong side of entry for a{" "}
                {direction.toUpperCase()} trade. Double-check your price.
              </span>
            </div>
          )}

          {calculations.effectiveRiskUsd != null &&
            calculations.effectiveRiskUsd > maxRiskPerTradeUsd && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Risk (${calculations.effectiveRiskUsd.toFixed(2)}) exceeds
                  your max risk per trade guardrail ($
                  {maxRiskPerTradeUsd.toFixed(2)}).
                </span>
              </div>
            )}
        </CollapsibleSection>

        {/* Section 2: System Context (Required for manual entry) */}
        <CollapsibleSection
          title="2. System Context *"
          storageKey="tradelog:form:context"
          defaultOpen
          summary={
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
              {session || "No session"} · {htfBias ? htfBias : "No bias"} · {entryType || "No setup"}
            </span>
          }
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="trade-session"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Session *
              </label>
              <select
                id="trade-session"
                required
                value={session}
                onChange={(e) =>
                  setSession(e.target.value as TradingSession | "")
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              >
                <option value="" disabled>
                  Select session...
                </option>
                {SESSIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="trade-bias"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                4H Bias *
              </label>
              <select
                id="trade-bias"
                required
                value={htfBias}
                onChange={(e) => setHtfBias(e.target.value as HtfBias | "")}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              >
                <option value="" disabled>
                  Select 4H bias...
                </option>
                <option value="bullish">Bullish</option>
                <option value="bearish">Bearish</option>
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="trade-entry-type"
                  className="text-xs font-medium text-zinc-400"
                >
                  15M Entry Type *
                </label>
                <button
                  type="button"
                  onClick={() => setShowCustomEntryInput((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                >
                  {showCustomEntryInput ? (
                    <>
                      <X className="h-3 w-3" />
                      Cancel
                    </>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" />
                      Custom Entry
                    </>
                  )}
                </button>
              </div>
              <select
                id="trade-entry-type"
                required
                value={entryType}
                onChange={(e) => setEntryType(e.target.value)}
                disabled={savingCustomEntryType}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none disabled:opacity-60"
              >
                <option value="" disabled>
                  Select entry type...
                </option>
                {entryTypeOptions.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>

              {showCustomEntryInput && (
                <div className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    value={customEntryTypeInput}
                    onChange={(e) => setCustomEntryTypeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleAddCustomEntryType();
                      }
                    }}
                    placeholder="e.g. Liquidity Sweep, Judas Swing..."
                    className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!customEntryTypeInput.trim() || savingCustomEntryType}
                    onClick={() => void handleAddCustomEntryType()}
                    className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>

          {calculations.againstHtfBias && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                You are logging a {direction.toUpperCase()} trade against your{" "}
                {htfBias} 4H bias.
              </span>
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={biasFlipRecent}
                onChange={(e) => setBiasFlipRecent(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              4H bias flipped within last 3 days
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={zoneCorrect}
                onChange={(e) => setZoneCorrect(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Zone in premium (sell) / discount (buy)
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={liquidityTarget}
                onChange={(e) => setLiquidityTarget(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              TP placed at a liquidity zone
            </label>
          </div>
        </CollapsibleSection>

        {/* Section 3: Trade Management */}
        <CollapsibleSection
          title="3. Trade Management"
          storageKey="tradelog:form:management"
          defaultOpen={mode === "edit" || beHit || partialTaken || reachedTpAfterExit}
          summary={
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
              {[
                beHit ? "BE hit" : null,
                partialTaken ? "Partial" : null,
                reachedTpAfterExit ? "Reached TP later" : null,
              ]
                .filter(Boolean)
                .join(" · ") || "None marked"}
            </span>
          }
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={beHit}
                onChange={(e) => setBeHit(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Moved SL to breakeven (BE hit)
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={partialTaken}
                onChange={(e) => setPartialTaken(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Partial profit taken (~100 pips)
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={reachedTpAfterExit}
                onChange={(e) => setReachedTpAfterExit(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Price later reached TP anyway
            </label>
          </div>
        </CollapsibleSection>

        {/* Section 4: Pre-Trade Checklist */}
        <CollapsibleSection
          title="4. Pre-Trade Checklist"
          storageKey="tradelog:form:checklist"
          defaultOpen
          summary={
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                checklistPassed
                  ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                  : "bg-zinc-800 text-zinc-400"
              }`}
            >
              {checklistPassed && <CheckCircle2 className="h-3.5 w-3.5" />}
              {checkedCount}/{checklistFields.length}{" "}
              {checklistPassed ? "Passed" : "Checked"}
            </span>
          }
          headerActions={
            <button
              type="button"
              onClick={() => setAllChecklistItems(!checklistPassed)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
            >
              {checklistPassed
                ? "Uncheck All"
                : `Check All ${checklistFields.length}`}
            </button>
          }
        >

          {(topRules.length > 0 || topWeakness) && (
            <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
              {topRules.length > 0 && (
                <div>
                  <span className="font-semibold text-emerald-300">
                    Active Rules:
                  </span>{" "}
                  <span className="text-zinc-300">
                    {topRules.map((r) => r.rule_text).join(" · ")}
                  </span>
                </div>
              )}
              {topWeakness && (
                <div className={topRules.length > 0 ? "mt-1.5" : ""}>
                  <span className="font-semibold text-amber-300">
                    Watch Weakness:
                  </span>{" "}
                  <span className="text-zinc-300">
                    {topWeakness.title}
                    {topWeakness.action_plan ? ` (${topWeakness.action_plan})` : ""}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {checklistFields.map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs text-zinc-200"
              >
                <input
                  type="checkbox"
                  checked={Boolean(checklistItems[item.key])}
                  onChange={() => toggleChecklistItem(item.key)}
                  className="h-4 w-4 accent-emerald-500"
                />
                {item.label}
              </label>
            ))}
          </div>

          <div className="mt-3 rounded-lg border border-dashed border-zinc-800 bg-zinc-950/40 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newConfluenceInput}
                onChange={(e) => {
                  setNewConfluenceInput(e.target.value);
                  if (confluenceFeedback) setConfluenceFeedback(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddCustomConfluence();
                  }
                }}
                placeholder="Add new confluence to your model (e.g. Liquidity sweep confirmed)..."
                className="min-w-[220px] flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                disabled={!newConfluenceInput.trim() || savingConfluence}
                onClick={() => void handleAddCustomConfluence()}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:border-emerald-500/50 hover:text-emerald-200 disabled:opacity-50"
              >
                {savingConfluence ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Add Confluence
              </button>
            </div>
            {confluenceFeedback && (
              <p className="mt-1.5 text-[11px] text-emerald-400">
                {confluenceFeedback}
              </p>
            )}
          </div>

          <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs font-medium text-zinc-100">
            <input
              type="checkbox"
              checked={followedPlan}
              onChange={(e) => setFollowedPlan(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            I followed my trading plan on this trade
          </label>
        </CollapsibleSection>

        {/* Section 5: Psychology, Emotions & Mistakes */}
        <CollapsibleSection
          title="5. Psychology, Emotions & Mistakes"
          subtitle="Honest emotional and mistake tags drive your Psychology & Weaknesses analytics."
          storageKey="tradelog:form:psychology"
          defaultOpen
          contentClassName="border-t border-zinc-800/70 p-5 space-y-5"
          summary={
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
              {mentalStateBefore != null ? `State ${mentalStateBefore}/5 · ` : ""}
              {emotionTagsBefore.length + emotionTagsAfter.length} emotion · {mistakeTags.length} mistake
            </span>
          }
        >
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
            Reminder: Fill <span className="font-semibold">Mental State</span> and{" "}
            <span className="font-semibold">Emotions Before Entry</span> BEFORE
            you know the trade result so hindsight doesn&apos;t bias your data.
          </div>

          {/* Mental State Before Entry (1-5) */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">
                Mental State Before Entry (1 = calm/focused, 5 = anxious/impatient)
              </span>
              {mentalStateBefore != null && (
                <button
                  type="button"
                  onClick={() => setMentalStateBefore(null)}
                  className="text-[11px] text-zinc-500 hover:text-zinc-300"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[1, 2, 3, 4, 5].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setMentalStateBefore(lvl)}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
                    mentalStateBefore === lvl
                      ? lvl <= 2
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                        : lvl === 3
                        ? "border-sky-500/60 bg-sky-500/15 text-sky-300"
                        : "border-rose-500/60 bg-rose-500/15 text-rose-300"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {MENTAL_STATE_LABELS[lvl]}
                </button>
              ))}
            </div>
          </div>

          {/* Emotions Before */}
          <div>
            <span className="mb-2 block text-xs font-medium text-zinc-400">
              Emotions Before Entry
            </span>
            <div className="flex flex-wrap gap-1.5">
              {EMOTIONS_BEFORE_OPTIONS.map((tag) => {
                const selected = emotionTagsBefore.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag, setEmotionTagsBefore)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      selected
                        ? "border-sky-500/60 bg-sky-500/15 text-sky-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Emotions After */}
          <div>
            <span className="mb-2 block text-xs font-medium text-zinc-400">
              Emotions After Exit
            </span>
            <div className="flex flex-wrap gap-1.5">
              {EMOTIONS_AFTER_OPTIONS.map((tag) => {
                const selected = emotionTagsAfter.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag, setEmotionTagsAfter)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      selected
                        ? "border-purple-500/60 bg-purple-500/15 text-purple-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mistake Tags */}
          <div>
            <span className="mb-2 block text-xs font-medium text-zinc-400">
              Mistake Tags
            </span>
            <div className="flex flex-wrap gap-1.5">
              {mistakeOptions.map((tag) => {
                const selected = mistakeTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag, setMistakeTags)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      selected
                        ? "border-rose-500/60 bg-rose-500/15 text-rose-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={customMistakeInput}
                onChange={(e) => setCustomMistakeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustomMistakeTag();
                  }
                }}
                placeholder="Add custom mistake tag..."
                className="w-60 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustomMistakeTag}
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
              >
                Add Tag
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="trade-felt-during"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                What I Felt During the Trade
              </label>
              <textarea
                id="trade-felt-during"
                rows={2}
                value={whatIFeltDuring}
                onChange={(e) => setWhatIFeltDuring(e.target.value)}
                placeholder="Urge to close early, moved SL, felt calm waiting for TP..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="trade-mistake-exp"
                className="mb-1.5 block text-xs font-medium text-zinc-400"
              >
                Mistake Explanation (if any)
              </label>
              <textarea
                id="trade-mistake-exp"
                rows={2}
                value={mistakeExplanation}
                onChange={(e) => setMistakeExplanation(e.target.value)}
                placeholder="Why did this mistake happen? What triggered it?"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>
        </CollapsibleSection>

        {/* Section 6: Notes & Lesson Learned */}
        <CollapsibleSection
          title="6. Notes & Lesson Learned"
          storageKey="tradelog:form:notes"
          defaultOpen={mode === "edit" || Boolean(lessonLearned || notes)}
          contentClassName="border-t border-zinc-800/70 p-5 space-y-4"
          summary={
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
              {lessonLearned || notes ? "Has notes" : "Optional"}
            </span>
          }
        >

          <div>
            <label
              htmlFor="trade-lesson"
              className="mb-1.5 block text-xs font-medium text-zinc-400"
            >
              Key Lesson Learned
            </label>
            <input
              id="trade-lesson"
              type="text"
              value={lessonLearned}
              onChange={(e) => setLessonLearned(e.target.value)}
              placeholder="One concrete takeaway to carry into the next trade..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="trade-notes"
              className="mb-1.5 block text-xs font-medium text-zinc-400"
            >
              Setup &amp; Execution Notes
            </label>
            <textarea
              id="trade-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Setup observations, market structure notes, execution thoughts..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
        </CollapsibleSection>

        {/* Sticky Bottom Action Bar */}
        <div className="sticky bottom-14 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/95 px-4 py-3 shadow-xl backdrop-blur lg:bottom-3">
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-400">
            <span>
              SL:{" "}
              <strong className="text-zinc-200">
                {calculations.slPips != null ? `${calculations.slPips}p` : "—"}
              </strong>
            </span>
            <span>
              Risk:{" "}
              <strong className="text-zinc-200">
                {calculations.effectiveRiskUsd != null
                  ? `$${calculations.effectiveRiskUsd.toFixed(2)}`
                  : "—"}
              </strong>
              {calculations.actualRiskPercent != null && (
                <span className="text-zinc-500">
                  {" "}
                  ({calculations.actualRiskPercent.toFixed(2)}%)
                </span>
              )}
            </span>
            {calculations.plannedRR != null && (
              <span>
                R:R{" "}
                <strong className="text-emerald-400">
                  1:{calculations.plannedRR.toFixed(2)}
                </strong>
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {mode === "create" ? "Save Trade" : "Update Trade"}
          </button>
        </div>
      </form>
    </div>
  );
}
