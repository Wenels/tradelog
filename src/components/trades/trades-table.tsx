"use client";

import { useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpDown,
  Filter,
  Plus,
  Search,
  Tag,
  TrendingDown,
  TrendingUp,
  X,
  AlertCircle,
} from "lucide-react";
import type { TradeRow, AccountRow, EntryType, TradingSession, HtfBias } from "@/types/database";
import { getEntryTypeShortLabel } from "@/lib/trading/calculations";
import { DEFAULT_ENTRY_TYPES } from "@/lib/supabase/ensure-user-settings";

type SortField = "open_time" | "symbol" | "pnl_usd" | "r_multiple" | "lot_size" | "risk_usd";
type SortDir = "asc" | "desc";

type TradesTableProps = {
  trades: TradeRow[];
  accounts: AccountRow[];
  activeAccountId: string | null;
  availableEntryTypes?: string[];
  thumbnailMap?: Record<string, string>;
};

type SortButtonProps = {
  field: SortField;
  label: string;
  activeField: SortField;
  onToggle: (f: SortField) => void;
};

function SortButton({ field, label, activeField, onToggle }: SortButtonProps) {
  return (
    <button
      type="button"
      onClick={() => onToggle(field)}
      className="inline-flex items-center gap-1 hover:text-zinc-100"
    >
      {label}
      <ArrowUpDown
        className={`h-3 w-3 ${activeField === field ? "text-emerald-400" : "text-zinc-600"}`}
      />
    </button>
  );
}

const SESSIONS: Array<TradingSession | "Untagged"> = ["Asia", "London", "New York", "Untagged"];
const HTF_BIASES: Array<HtfBias | "Untagged"> = ["bullish", "bearish", "Untagged"];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

function RBadge({ value }: { value: number | null | undefined }) {
  if (value == null) {
    return <span className="text-zinc-500 text-xs">Open</span>;
  }
  const cls = value > 0
    ? "text-emerald-400"
    : value < 0
    ? "text-rose-400"
    : "text-zinc-300";
  return (
    <span className={`font-mono text-xs font-semibold ${cls}`}>
      {value > 0 ? "+" : ""}{value.toFixed(2)}R
    </span>
  );
}

function PnlBadge({ value }: { value: number | null | undefined }) {
  if (value == null) {
    return <span className="text-zinc-500 text-xs">—</span>;
  }
  const cls = value > 0 ? "text-emerald-400" : value < 0 ? "text-rose-400" : "text-zinc-300";
  return (
    <span className={`font-mono text-xs font-semibold ${cls}`}>
      {value > 0 ? "+" : value < 0 ? "-" : ""}${Math.abs(value).toFixed(2)}
    </span>
  );
}

function EntryTypePill({ type }: { type: EntryType | null | undefined }) {
  if (!type) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
        <Tag className="h-2.5 w-2.5" />
        Untagged
      </span>
    );
  }
  return (
    <span
      title={type}
      className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300"
    >
      {getEntryTypeShortLabel(type)}
    </span>
  );
}

export function TradesTable({
  trades,
  accounts,
  activeAccountId,
  availableEntryTypes,
  thumbnailMap = {},
}: TradesTableProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filterAccount, setFilterAccount] = useState<string>(activeAccountId ?? "all");
  const [filterEntryType, setFilterEntryType] = useState<string>("all");
  const [filterSession, setFilterSession] = useState<string>("all");
  const [filterBias, setFilterBias] = useState<string>("all");
  const [filterResult, setFilterResult] = useState<string>("all");
  const [filterMistakeTag, setFilterMistakeTag] = useState<string>("all");
  const [filterEmotionTag, setFilterEmotionTag] = useState<string>("all");
  const [filterUntagged, setFilterUntagged] = useState<boolean>(false);
  const [sortField, setSortField] = useState<SortField>("open_time");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [showFilters, setShowFilters] = useState(false);

  const entryTypeFilterOptions = useMemo(() => {
    const base = availableEntryTypes?.length
      ? availableEntryTypes
      : DEFAULT_ENTRY_TYPES;
    const set = new Set<string>(base);
    for (const t of trades) {
      if (t.entry_type && t.entry_type.trim()) {
        set.add(t.entry_type.trim());
      }
    }
    return [...Array.from(set), "Untagged"];
  }, [availableEntryTypes, trades]);

  const availableMistakeTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of trades) {
      for (const tag of t.mistake_tags ?? []) {
        if (tag.trim()) set.add(tag.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [trades]);

  const availableEmotionTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of trades) {
      for (const tag of [...(t.emotion_tags_before ?? []), ...(t.emotion_tags_after ?? [])]) {
        if (tag.trim()) set.add(tag.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [trades]);

  const toggleSort = useCallback((field: SortField) => {
    setSortField((prev) => {
      if (prev === field) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        return prev;
      }
      setSortDir("desc");
      return field;
    });
  }, []);

  const filtered = useMemo(() => {
    return trades.filter((trade) => {
      if (filterAccount !== "all" && trade.account_id !== filterAccount) return false;
      if (filterEntryType !== "all") {
        if (filterEntryType === "Untagged" && trade.entry_type != null) return false;
        if (filterEntryType !== "Untagged" && trade.entry_type !== filterEntryType) return false;
      }
      if (filterSession !== "all") {
        if (filterSession === "Untagged" && trade.session != null) return false;
        if (filterSession !== "Untagged" && trade.session !== filterSession) return false;
      }
      if (filterBias !== "all") {
        if (filterBias === "Untagged" && trade.htf_bias != null) return false;
        if (filterBias !== "Untagged" && trade.htf_bias !== filterBias) return false;
      }
      if (filterResult !== "all") {
        if (filterResult === "win" && (trade.pnl_usd == null || trade.pnl_usd <= 0)) return false;
        if (filterResult === "loss" && (trade.pnl_usd == null || trade.pnl_usd >= 0)) return false;
        if (filterResult === "be" && trade.pnl_usd !== 0) return false;
        if (filterResult === "open" && trade.pnl_usd != null) return false;
      }
      if (filterMistakeTag !== "all") {
        if (!(trade.mistake_tags ?? []).includes(filterMistakeTag)) return false;
      }
      if (filterEmotionTag !== "all") {
        const allEmotions = [
          ...(trade.emotion_tags_before ?? []),
          ...(trade.emotion_tags_after ?? []),
        ];
        if (!allEmotions.includes(filterEmotionTag)) return false;
      }
      if (filterUntagged) {
        const hasUntagged = !trade.session || !trade.htf_bias || !trade.entry_type;
        if (!hasUntagged) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const haystack = [
          trade.symbol,
          trade.direction,
          trade.entry_type,
          trade.session,
          trade.htf_bias,
          trade.notes,
          ...(trade.mistake_tags ?? []),
          ...(trade.emotion_tags_before ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    trades, filterAccount, filterEntryType, filterSession,
    filterBias, filterResult, filterMistakeTag, filterEmotionTag, filterUntagged, search,
  ]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let aVal: number | string | null = null;
      let bVal: number | string | null = null;
      switch (sortField) {
        case "open_time":
          aVal = a.open_time ?? "";
          bVal = b.open_time ?? "";
          break;
        case "symbol":
          aVal = a.symbol ?? "";
          bVal = b.symbol ?? "";
          break;
        case "pnl_usd":
          aVal = a.pnl_usd ?? -Infinity;
          bVal = b.pnl_usd ?? -Infinity;
          break;
        case "r_multiple":
          aVal = a.r_multiple ?? -Infinity;
          bVal = b.r_multiple ?? -Infinity;
          break;
        case "lot_size":
          aVal = a.lot_size;
          bVal = b.lot_size;
          break;
        case "risk_usd":
          aVal = a.risk_usd ?? -Infinity;
          bVal = b.risk_usd ?? -Infinity;
          break;
      }
      if (typeof aVal === "string") {
        return sortDir === "asc"
          ? aVal.localeCompare(bVal as string)
          : (bVal as string).localeCompare(aVal);
      }
      const diff = (aVal as number) - (bVal as number);
      return sortDir === "asc" ? diff : -diff;
    });
  }, [filtered, sortField, sortDir]);

  const untaggedCount = trades.filter(
    (t) => !t.session || !t.htf_bias || !t.entry_type
  ).length;

  const activeFilterCount = [
    filterAccount !== (activeAccountId ?? "all") && filterAccount !== "all",
    filterEntryType !== "all",
    filterSession !== "all",
    filterBias !== "all",
    filterResult !== "all",
    filterMistakeTag !== "all",
    filterEmotionTag !== "all",
    filterUntagged,
  ].filter(Boolean).length;

  const filteredSummary = useMemo(() => {
    let closed = 0;
    let wins = 0;
    let losses = 0;
    let netPnl = 0;
    let rSum = 0;
    let rCount = 0;
    for (const t of filtered) {
      if (t.pnl_usd != null) {
        closed += 1;
        netPnl += t.pnl_usd;
        if (t.pnl_usd > 0) wins += 1;
        else if (t.pnl_usd < 0) losses += 1;
      }
      if (t.r_multiple != null && Number.isFinite(t.r_multiple)) {
        rSum += t.r_multiple;
        rCount += 1;
      }
    }
    const decisive = wins + losses;
    const winRate = decisive > 0 ? (wins / decisive) * 100 : null;
    const avgR = rCount > 0 ? rSum / rCount : null;
    return { closed, wins, losses, netPnl, winRate, avgR };
  }, [filtered]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Trades</h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            {filtered.length} of {trades.length} trade{trades.length !== 1 ? "s" : ""}
            {untaggedCount > 0 && (
              <button
                type="button"
                onClick={() => setFilterUntagged((prev) => !prev)}
                className="ml-2 inline-flex items-center gap-1 text-amber-400 hover:text-amber-300"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                {untaggedCount} untagged CSV import{untaggedCount !== 1 ? "s" : ""}
              </button>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/settings#csv-tools"
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            CSV Import / PDF Report
          </Link>
          <Link
            href="/trades/new"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            Log Trade
          </Link>
        </div>
      </div>

      {untaggedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
            {untaggedCount} imported trade{untaggedCount === 1 ? " is" : "s are"} missing Session, 4H Bias, or Entry Type. Click any highlighted row to complete it.
          </span>
          <button
            type="button"
            onClick={() => setFilterUntagged((prev) => !prev)}
            className="font-semibold text-amber-300 underline hover:text-amber-100"
          >
            {filterUntagged ? "Show All Trades" : "Filter Untagged Only"}
          </button>
        </div>
      )}

      {/* Search + filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            placeholder="Search symbol, notes, tags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-2 pr-3 pl-9 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((prev) => !prev)}
          aria-expanded={showFilters}
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${
            showFilters || activeFilterCount > 0
              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
              : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
          }`}
        >
          <Filter className="h-4 w-4" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Quick 1-tap result chips + live filtered stats strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All" },
            { id: "win", label: "Wins" },
            { id: "loss", label: "Losses" },
            { id: "be", label: "BE" },
            { id: "open", label: "Open" },
          ].map((chip) => {
            const active = filterResult === chip.id && !filterUntagged;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setFilterResult(chip.id);
                  if (chip.id === "all") setFilterUntagged(false);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
          {untaggedCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterUntagged((prev) => !prev)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                filterUntagged
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-300"
                  : "border-zinc-800 bg-zinc-950 text-amber-400/80 hover:border-amber-500/40"
              }`}
            >
              Untagged ({untaggedCount})
            </button>
          )}
        </div>

        {filtered.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-800/80 bg-zinc-900/40 px-3 py-1.5 font-mono text-xs">
            <span className="text-zinc-400">
              {filteredSummary.wins}W·{filteredSummary.losses}L
            </span>
            {filteredSummary.winRate != null && (
              <span className="text-zinc-300">
                {filteredSummary.winRate.toFixed(0)}% WR
              </span>
            )}
            <span
              className={
                filteredSummary.netPnl > 0
                  ? "font-semibold text-emerald-400"
                  : filteredSummary.netPnl < 0
                  ? "font-semibold text-rose-400"
                  : "text-zinc-300"
              }
            >
              {filteredSummary.netPnl > 0 ? "+" : filteredSummary.netPnl < 0 ? "-" : ""}$
              {Math.abs(filteredSummary.netPnl).toFixed(2)}
            </span>
            {filteredSummary.avgR != null && (
              <span
                className={
                  filteredSummary.avgR > 0
                    ? "text-emerald-400"
                    : filteredSummary.avgR < 0
                    ? "text-rose-400"
                    : "text-zinc-300"
                }
              >
                {filteredSummary.avgR > 0 ? "+" : ""}
                {filteredSummary.avgR.toFixed(2)}R avg
              </span>
            )}
          </div>
        )}
      </div>

      {showFilters && (
        <div className="flex flex-wrap gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Account</label>
            <select
              value={filterAccount}
              onChange={(e) => setFilterAccount(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="all">All accounts</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  [{acc.type.toUpperCase()}] {acc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Entry Type</label>
            <select
              value={filterEntryType}
              onChange={(e) => setFilterEntryType(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="all">All types</option>
              {entryTypeFilterOptions.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Session</label>
            <select
              value={filterSession}
              onChange={(e) => setFilterSession(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="all">All sessions</option>
              {SESSIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">4H Bias</label>
            <select
              value={filterBias}
              onChange={(e) => setFilterBias(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="all">All biases</option>
              {HTF_BIASES.map((b) => (
                <option key={b} value={b}>{b.charAt(0).toUpperCase() + b.slice(1)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Result</label>
            <select
              value={filterResult}
              onChange={(e) => setFilterResult(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="all">All results</option>
              <option value="win">Win</option>
              <option value="loss">Loss</option>
              <option value="be">Breakeven</option>
              <option value="open">Open / Pending</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Mistake Tag</label>
            <select
              value={filterMistakeTag}
              onChange={(e) => setFilterMistakeTag(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="all">All mistakes</option>
              {availableMistakeTags.map((tag) => (
                <option key={tag} value={tag}>{tag}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Emotion Tag</label>
            <select
              value={filterEmotionTag}
              onChange={(e) => setFilterEmotionTag(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="all">All emotions</option>
              {availableEmotionTags.map((tag) => (
                <option key={tag} value={tag}>{tag}</option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={filterUntagged}
                onChange={(e) => setFilterUntagged(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-500"
              />
              Untagged only
            </label>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setFilterAccount(activeAccountId ?? "all");
                setFilterEntryType("all");
                setFilterSession("all");
                setFilterBias("all");
                setFilterResult("all");
                setFilterMistakeTag("all");
                setFilterEmotionTag("all");
                setFilterUntagged(false);
                setSearch("");
              }}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-400 transition hover:text-zinc-200"
            >
              Reset
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      {sorted.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center">
          <TrendingUp className="mx-auto h-8 w-8 text-zinc-600" />
          <p className="mt-3 text-sm font-medium text-zinc-200">
            {trades.length === 0 ? "No trades yet" : "No trades match your filters"}
          </p>
          {trades.length === 0 && (
            <Link
              href="/trades/new"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" />
              Log your first trade
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* Mobile thumb-friendly card list */}
          <div className="space-y-2.5 md:hidden">
            {sorted.map((trade) => {
              const isOpen = trade.pnl_usd == null;
              const hasUntagged =
                !trade.session || !trade.htf_bias || !trade.entry_type;

              return (
                <button
                  key={trade.id}
                  type="button"
                  onClick={() => router.push(`/trades/${trade.id}`)}
                  className={`block w-full rounded-xl border p-3.5 text-left transition active:scale-[0.99] ${
                    hasUntagged
                      ? "border-amber-500/40 bg-amber-500/5"
                      : "border-zinc-800/90 bg-zinc-900/50 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {thumbnailMap[trade.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumbnailMap[trade.id]}
                          alt="Entry screenshot"
                          className="h-10 w-14 shrink-0 rounded-md object-cover"
                        />
                      ) : null}
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-zinc-100">
                            {trade.symbol}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              trade.direction === "buy"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {trade.direction.toUpperCase()}
                          </span>
                          <EntryTypePill type={trade.entry_type} />
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-500">
                          {formatDate(trade.open_time)} {formatTime(trade.open_time)}
                          {trade.session ? ` · ${trade.session}` : ""}
                          {` · ${Number(trade.lot_size).toFixed(2)} lots`}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      {isOpen ? (
                        <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                          OPEN
                        </span>
                      ) : (
                        <>
                          <div>
                            <PnlBadge value={trade.pnl_usd} />
                          </div>
                          <div>
                            <RBadge value={trade.r_multiple} />
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {(trade.mistake_tags.length > 0 || hasUntagged) && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {hasUntagged && (
                        <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300">
                          Needs tagging
                        </span>
                      )}
                      {trade.mistake_tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] text-rose-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-xl border border-zinc-800/90 md:block">
            <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/80 text-xs text-zinc-500">
                <th className="w-12 px-2 py-3" aria-label="Thumbnail" />
                <th className="px-4 py-3 text-left font-medium">
                  <SortButton field="open_time" label="Date" activeField={sortField} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 text-left font-medium">
                  <SortButton field="symbol" label="Symbol" activeField={sortField} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 text-left font-medium">Dir</th>
                <th className="px-4 py-3 text-left font-medium">Setup</th>
                <th className="px-4 py-3 text-left font-medium">Session</th>
                <th className="px-4 py-3 text-left font-medium">Bias</th>
                <th className="px-4 py-3 text-right font-medium">
                  <SortButton field="lot_size" label="Lots" activeField={sortField} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <SortButton field="risk_usd" label="Risk" activeField={sortField} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <SortButton field="r_multiple" label="R" activeField={sortField} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <SortButton field="pnl_usd" label="P&L" activeField={sortField} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 text-left font-medium">Tags</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((trade) => {
                const isWin = trade.pnl_usd != null && trade.pnl_usd > 0;
                const isLoss = trade.pnl_usd != null && trade.pnl_usd < 0;
                const isOpen = trade.pnl_usd == null;
                const hasUntagged = !trade.session || !trade.htf_bias || !trade.entry_type;

                return (
                  <tr
                    key={trade.id}
                    onClick={() => router.push(`/trades/${trade.id}`)}
                    className={`cursor-pointer border-b border-zinc-800/60 transition hover:bg-zinc-800/50 ${
                      hasUntagged ? "bg-amber-500/5" : ""
                    }`}
                  >
                    {/* Entry thumbnail */}
                    <td className="w-12 px-2 py-2">
                      {thumbnailMap[trade.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumbnailMap[trade.id]}
                          alt="Entry screenshot"
                          className="h-8 w-12 rounded object-cover opacity-80 group-hover:opacity-100"
                        />
                      ) : (
                        <div className="h-8 w-12 rounded bg-zinc-800/60" />
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-zinc-200">
                        {formatDate(trade.open_time)}
                      </div>
                      <div className="text-[11px] text-zinc-500">{formatTime(trade.open_time)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-zinc-100">{trade.symbol}</div>
                      {trade.is_sample && (
                        <span className="text-[10px] text-zinc-500">sample</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          trade.direction === "buy"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-rose-500/15 text-rose-400"
                        }`}
                      >
                        {trade.direction === "buy" ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {trade.direction.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <EntryTypePill type={trade.entry_type} />
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-300">
                      {trade.session ?? <span className="text-zinc-600">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      {trade.htf_bias ? (
                        <span
                          className={`text-[11px] font-medium ${
                            trade.htf_bias === "bullish" ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {trade.htf_bias.charAt(0).toUpperCase() + trade.htf_bias.slice(1)}
                        </span>
                      ) : (
                        <span className="text-zinc-600 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-200">
                      {Number(trade.lot_size).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400">
                      {trade.risk_usd != null ? `$${Number(trade.risk_usd).toFixed(2)}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <RBadge value={trade.r_multiple} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isOpen ? (
                        <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                          OPEN
                        </span>
                      ) : (
                        <div className="text-right">
                          <PnlBadge value={trade.pnl_usd} />
                          {(isWin || isLoss) && (
                            <span
                              className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                isWin ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"
                              }`}
                            >
                              {isWin ? "W" : "L"}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {trade.mistake_tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] text-rose-300"
                          >
                            {tag}
                          </span>
                        ))}
                        {trade.mistake_tags.length > 2 && (
                          <span className="text-[10px] text-zinc-500">
                            +{trade.mistake_tags.length - 2}
                          </span>
                        )}
                        {hasUntagged && (
                          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                            Untagged
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
