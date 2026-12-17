"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { JournalEntryRow, JournalEntryType } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import { getTodayDateKeyInTimezone } from "@/lib/trading/calculations";
import { CollapsibleSection } from "@/components/ui/collapsible-section";

type JournalClientProps = {
  userId: string;
  timezone: string;
  initialEntries: JournalEntryRow[];
  initialError?: string | null;
};

const ENTRY_TYPES: JournalEntryType[] = [
  "general",
  "weekly reflection",
  "after a big win",
  "after a big loss",
  "pre-live-trading commitment",
];

const TYPE_BADGES: Record<JournalEntryType, string> = {
  general: "border-zinc-700 bg-zinc-800 text-zinc-300",
  "weekly reflection": "border-sky-500/30 bg-sky-500/10 text-sky-300",
  "after a big win": "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  "after a big loss": "border-rose-500/30 bg-rose-500/10 text-rose-300",
  "pre-live-trading commitment":
    "border-amber-500/30 bg-amber-500/10 text-amber-300",
};

const MOOD_LABELS: Record<number, string> = {
  1: "1 · Tilted / Low",
  2: "2 · Tense / Uneasy",
  3: "3 · Neutral",
  4: "4 · Calm / Steady",
  5: "5 · Focused / Clear",
};

const WRITING_PROMPTS: Array<{
  label: string;
  type: JournalEntryType;
  suggestedTitle: string;
  promptText: string;
}> = [
  {
    label: "After a Big Loss",
    type: "after a big loss",
    suggestedTitle: "Post-Loss Reset & Trigger Review",
    promptText:
      "1. Did I follow my 4H bias and 15M entry rules on this loss?\n\n2. What emotion was strongest before and during the trade?\n\n3. Am I feeling any urge to make the money back right now?\n\n4. What concrete action will reset my head before the next session?",
  },
  {
    label: "After a Big Win",
    type: "after a big win",
    suggestedTitle: "Post-Win Guard Against Overconfidence",
    promptText:
      "1. Was this trade strictly A+ system execution or did luck help?\n\n2. Where might overconfidence creep in on my very next setup?\n\n3. What rule keeps my lot size and selectivity unchanged tomorrow?",
  },
  {
    label: "Weekly Reflection",
    type: "weekly reflection",
    suggestedTitle: "Weekly Edge & Discipline Reflection",
    promptText:
      "1. Best executed trade this week (and why):\n\n2. Worst rule break or emotional entry this week:\n\n3. Did I stay patient outside trending 15M conditions?\n\n4. #1 weakness to tighten next week:",
  },
  {
    label: "Pre-Live Commitment",
    type: "pre-live-trading commitment",
    suggestedTitle: "Pre-Live Trading Standards Commitment",
    promptText:
      "1. Why am I ready (or not yet ready) to move from demo to live Exness?\n\n2. Non-negotiable checklist & daily loss limit I commit to honoring:\n\n3. What happens automatically if I take 2 losses in a row?",
  },
  {
    label: "Session Check-In",
    type: "general",
    suggestedTitle: "Pre-Session Mental Check-In",
    promptText:
      "1. Sleep, energy, and outside distractions today:\n\n2. 4H bias on XAUUSD / EURUSD / GBPAUD:\n\n3. What invalidates trading today (e.g. ranging price action, news)?",
  },
];

function buildCalendarDays(year: number, month: number) {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const lastOfMonth = new Date(Date.UTC(year, month, 0));
  const daysInMonth = lastOfMonth.getUTCDate();
  const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const endOffset = 6 - ((lastOfMonth.getUTCDay() + 6) % 7);
  const total = startOffset + daysInMonth + endOffset;

  const cells: Array<{
    dateKey: string;
    dayOfMonth: number;
    inMonth: boolean;
  }> = [];

  for (let i = 0; i < total; i++) {
    const dt = new Date(Date.UTC(year, month - 1, 1 + i - startOffset));
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    cells.push({
      dateKey: `${y}-${m}-${d}`,
      dayOfMonth: dt.getUTCDate(),
      inMonth: dt.getUTCFullYear() === year && dt.getUTCMonth() + 1 === month,
    });
  }
  return cells;
}

export function JournalClient({
  userId,
  timezone,
  initialEntries,
  initialError = null,
}: JournalClientProps) {
  const router = useRouter();
  const todayKey = useMemo(() => getTodayDateKeyInTimezone(timezone), [timezone]);

  const initialYM = useMemo(() => {
    const [y, m] = todayKey.split("-").map(Number);
    return {
      year: y || new Date().getUTCFullYear(),
      month: m || new Date().getUTCMonth() + 1,
    };
  }, [todayKey]);

  const [entries, setEntries] = useState<JournalEntryRow[]>(initialEntries);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [moodFilter, setMoodFilter] = useState<string>("ALL");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);

  // Composer state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateInput, setDateInput] = useState(todayKey);
  const [titleInput, setTitleInput] = useState("");
  const [typeInput, setTypeInput] = useState<JournalEntryType>("general");
  const [moodInput, setMoodInput] = useState<string>("4");
  const [bodyInput, setBodyInput] = useState("");

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, JournalEntryRow[]>();
    for (const entry of entries) {
      const list = map.get(entry.date) ?? [];
      list.push(entry);
      map.set(entry.date, list);
    }
    return map;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (selectedDate && entry.date !== selectedDate) return false;
      if (typeFilter !== "ALL" && entry.type !== typeFilter) return false;
      if (moodFilter !== "ALL" && String(entry.mood ?? "") !== moodFilter) {
        return false;
      }
      if (q) {
        const hay = `${entry.title}\n${entry.body}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, selectedDate, typeFilter, moodFilter, searchQuery]);

  const calendarCells = useMemo(
    () => buildCalendarDays(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      month: "long",
      year: "numeric",
    }).format(new Date(Date.UTC(viewYear, viewMonth - 1, 1)));
  }, [viewYear, viewMonth]);

  function openNewComposer(prefillDate?: string) {
    setEditingId(null);
    setDateInput(prefillDate ?? selectedDate ?? todayKey);
    setTitleInput("");
    setTypeInput("general");
    setMoodInput("4");
    setBodyInput("");
    setErrorMessage(null);
    setShowForm(true);
  }

  function startEdit(entry: JournalEntryRow) {
    setEditingId(entry.id);
    setDateInput(entry.date);
    setTitleInput(entry.title);
    setTypeInput(entry.type);
    setMoodInput(entry.mood != null ? String(entry.mood) : "");
    setBodyInput(entry.body);
    setErrorMessage(null);
    setShowForm(true);
  }

  function applyPrompt(prompt: (typeof WRITING_PROMPTS)[number]) {
    setTypeInput(prompt.type);
    if (!titleInput.trim()) {
      setTitleInput(prompt.suggestedTitle);
    }
    setBodyInput((prev) =>
      prev.trim() ? `${prev.trim()}\n\n${prompt.promptText}` : prompt.promptText
    );
    if (!showForm) {
      setShowForm(true);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!titleInput.trim()) {
      setErrorMessage("Entry title is required.");
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    try {
      const supabase = createClient();
      const parsedMood = moodInput ? Number(moodInput) : null;
      const payload = {
        user_id: userId,
        date: dateInput || todayKey,
        title: titleInput.trim(),
        type: typeInput,
        mood: parsedMood,
        body: bodyInput,
      };

      if (editingId) {
        const { data, error } = await supabase
          .from("journal_entries")
          .update(payload)
          .eq("id", editingId)
          .select("*")
          .single();
        if (error) {
          setErrorMessage(error.message);
          return;
        }
        setEntries((prev) =>
          prev
            .map((item) => (item.id === editingId ? data : item))
            .sort((a, b) => b.date.localeCompare(a.date))
        );
      } else {
        const { data, error } = await supabase
          .from("journal_entries")
          .insert(payload)
          .select("*")
          .single();
        if (error) {
          setErrorMessage(error.message);
          return;
        }
        setEntries((prev) =>
          [data, ...prev].sort((a, b) => b.date.localeCompare(a.date))
        );
      }

      setShowForm(false);
      setEditingId(null);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save journal entry."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this journal entry permanently?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("journal_entries").delete().eq("id", id);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setEntries((prev) => prev.filter((item) => item.id !== id));
    router.refresh();
  }

  function prevMonth() {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Trading Journal
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Reflections, big-win/big-loss resets, weekly notes, and pre-live commitments ({entries.length} entries)
          </p>
        </div>

        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openNewComposer())}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? "Close Editor" : "New Entry"}
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      {/* Guided Writing Prompts Bar */}
      <CollapsibleSection
        title="Guided Writing Prompts"
        subtitle="Click any prompt to pre-fill a structured reflection in the editor"
        icon={<Sparkles className="h-4 w-4 text-emerald-400" />}
        storageKey="tradelog:journal:prompts"
        defaultOpen
        summary={
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
            {WRITING_PROMPTS.length} templates
          </span>
        }
      >
        <div className="flex flex-wrap gap-2">
          {WRITING_PROMPTS.map((prompt) => (
            <button
              key={prompt.label}
              type="button"
              onClick={() => applyPrompt(prompt)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
            >
              + {prompt.label}
            </button>
          ))}
        </div>
      </CollapsibleSection>

      {/* Editor / Composer */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-zinc-100">
            {editingId ? "Edit Journal Entry" : "New Journal Entry"}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-zinc-400">Title *</label>
              <input
                type="text"
                required
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Headline for this reflection..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">Date</label>
              <input
                type="date"
                required
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">Type</label>
              <select
                value={typeInput}
                onChange={(e) => setTypeInput(e.target.value as JournalEntryType)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              >
                {ENTRY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs text-zinc-400">
              Mood (1–5)
            </span>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMoodInput(String(m))}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    moodInput === String(m)
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {MOOD_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">
              Journal Body
            </label>
            <textarea
              rows={7}
              value={bodyInput}
              onChange={(e) => setBodyInput(e.target.value)}
              placeholder="Write honestly. Nobody else sees this..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingId ? "Update Entry" : "Save Entry"}
            </button>
          </div>
        </form>
      )}

      {/* Main Grid: Calendar View + Searchable Entries List */}
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* Left: Compact Calendar View */}
        <aside className="space-y-4">
          <CollapsibleSection
            title={monthLabel}
            icon={<CalendarIcon className="h-4 w-4 text-emerald-400" />}
            storageKey="tradelog:journal:calendar"
            defaultOpen
            contentClassName="border-t border-zinc-800/70 p-4"
            headerActions={
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={prevMonth}
                  aria-label="Previous month"
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewYear(initialYM.year);
                    setViewMonth(initialYM.month);
                  }}
                  className="rounded px-2 py-0.5 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  aria-label="Next month"
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            }
          >

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-zinc-500">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, idx) => (
                <div key={idx} className="py-1">
                  {d}
                </div>
              ))}
              {calendarCells.map((cell) => {
                const dayEntries = entriesByDate.get(cell.dateKey) ?? [];
                const isSelected = selectedDate === cell.dateKey;
                const hasEntry = dayEntries.length > 0;
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() =>
                      setSelectedDate((prev) =>
                        prev === cell.dateKey ? null : cell.dateKey
                      )
                    }
                    className={`relative flex h-9 flex-col items-center justify-center rounded-lg border text-xs transition ${
                      isSelected
                        ? "border-emerald-400 bg-emerald-500/20 text-emerald-200 font-semibold"
                        : !cell.inMonth
                        ? "border-transparent text-zinc-700"
                        : hasEntry
                        ? "border-sky-500/30 bg-sky-500/10 text-zinc-100 font-semibold"
                        : "border-zinc-800/70 bg-zinc-950/40 text-zinc-400 hover:border-zinc-700"
                    }`}
                  >
                    <span>{cell.dayOfMonth}</span>
                    {hasEntry && (
                      <span className="mt-0.5 h-1 w-1 rounded-full bg-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedDate && (
              <div className="mt-3 flex items-center justify-between border-t border-zinc-800 pt-3 text-xs">
                <span className="font-mono text-zinc-300">{selectedDate}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openNewComposer(selectedDate)}
                    className="font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    + Add on day
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    className="text-zinc-500 hover:text-zinc-300"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </CollapsibleSection>
        </aside>

        {/* Right: Search/Filter Bar + Entries */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search journal title or body..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by journal type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="ALL">All Types</option>
              {ENTRY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by mood"
              value={moodFilter}
              onChange={(e) => setMoodFilter(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="ALL">All Moods</option>
              {[1, 2, 3, 4, 5].map((m) => (
                <option key={m} value={String(m)}>
                  {MOOD_LABELS[m]}
                </option>
              ))}
            </select>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-zinc-600" />
              <p className="mt-3 text-sm font-medium text-zinc-300">
                No journal entries match your filters
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Click a guided writing prompt above or create a new entry.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEntries.map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-zinc-400">
                          {entry.date}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${TYPE_BADGES[entry.type]}`}
                        >
                          {entry.type}
                        </span>
                        {entry.mood != null && (
                          <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-mono text-zinc-300">
                            Mood {entry.mood}/5
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-zinc-100">
                        {entry.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(entry)}
                        aria-label={`Edit ${entry.title}`}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(entry.id)}
                        aria-label={`Delete ${entry.title}`}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {entry.body && (
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
                      {entry.body}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
