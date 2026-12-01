"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import type { WeaknessRow, WeaknessStatus } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  buildWeeklyMistakeSeries,
  countMistakeOccurrences,
  getTodayDateKeyInTimezone,
  type ClosedPsychologyTrade,
  type WeeklyMistakePoint,
} from "@/lib/trading/calculations";

type WeaknessesManagerProps = {
  userId: string;
  initialWeaknesses: WeaknessRow[];
  closedTrades: ClosedPsychologyTrade[];
  availableMistakeTags: string[];
  timezone: string;
};

type WeeklyTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload?: WeeklyMistakePoint }>;
};

function WeeklyMistakeTooltip({ active, payload }: WeeklyTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-zinc-100">Week of {pt.weekStartKey}</p>
      <p className="mt-1 font-mono text-rose-300">
        Linked Weakness Mistakes: {pt.linkedCount}
      </p>
      <p className="font-mono text-zinc-400">
        All Mistake Tags Logged: {pt.totalCount}
      </p>
    </div>
  );
}

const STATUS_BADGE: Record<WeaknessStatus, string> = {
  active: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  improving: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  fixed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
};

export function WeaknessesManager({
  userId,
  initialWeaknesses,
  closedTrades,
  availableMistakeTags,
  timezone,
}: WeaknessesManagerProps) {
  const router = useRouter();
  const [weaknesses, setWeaknesses] = useState<WeaknessRow[]>(initialWeaknesses);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [trigger, setTrigger] = useState("");
  const [firstNoticedDate, setFirstNoticedDate] = useState(() =>
    getTodayDateKeyInTimezone(timezone)
  );
  const [status, setStatus] = useState<WeaknessStatus>("active");
  const [linkedMistakeTag, setLinkedMistakeTag] = useState("");
  const [actionPlan, setActionPlan] = useState("");

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setTrigger("");
    setFirstNoticedDate(getTodayDateKeyInTimezone(timezone));
    setStatus("active");
    setLinkedMistakeTag("");
    setActionPlan("");
    setErrorMessage(null);
  }

  function startEdit(row: WeaknessRow) {
    setEditingId(row.id);
    setTitle(row.title);
    setDescription(row.description ?? "");
    setTrigger(row.trigger ?? "");
    setFirstNoticedDate(row.first_noticed_date);
    setStatus(row.status);
    setLinkedMistakeTag(row.linked_mistake_tag ?? "");
    setActionPlan(row.action_plan ?? "");
    setShowForm(true);
    setErrorMessage(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMessage("Weakness title is required.");
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    try {
      const supabase = createClient();
      const payload = {
        user_id: userId,
        title: title.trim(),
        description: description.trim() || null,
        trigger: trigger.trim() || null,
        first_noticed_date:
          firstNoticedDate || getTodayDateKeyInTimezone(timezone),
        status,
        linked_mistake_tag: linkedMistakeTag.trim() || null,
        action_plan: actionPlan.trim() || null,
      };

      if (editingId) {
        const { data, error } = await supabase
          .from("weaknesses")
          .update(payload)
          .eq("id", editingId)
          .select("*")
          .single();
        if (error) {
          setErrorMessage(error.message);
          return;
        }
        setWeaknesses((prev) => prev.map((w) => (w.id === editingId ? data : w)));
      } else {
        const { data, error } = await supabase
          .from("weaknesses")
          .insert(payload)
          .select("*")
          .single();
        if (error) {
          setErrorMessage(error.message);
          return;
        }
        setWeaknesses((prev) => [data, ...prev]);
      }

      resetForm();
      setShowForm(false);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save weakness."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(row: WeaknessRow, nextStatus: WeaknessStatus) {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("weaknesses")
      .update({ status: nextStatus })
      .eq("id", row.id)
      .select("*")
      .single();
    if (!error && data) {
      setWeaknesses((prev) => prev.map((w) => (w.id === row.id ? data : w)));
      router.refresh();
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this tracked weakness?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("weaknesses").delete().eq("id", id);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setWeaknesses((prev) => prev.filter((w) => w.id !== id));
    router.refresh();
  }

  const linkedTags = useMemo(
    () =>
      weaknesses
        .map((w) => w.linked_mistake_tag)
        .filter((t): t is string => Boolean(t && t.trim())),
    [weaknesses]
  );

  const weeklySeries = useMemo(
    () =>
      buildWeeklyMistakeSeries({
        trades: closedTrades,
        linkedMistakeTags: linkedTags,
        timezone,
        weeksCount: 8,
      }),
    [closedTrades, linkedTags, timezone]
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-400" />
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Weaknesses &amp; Progress Tracker
            </h2>
            <p className="text-xs text-zinc-500">
              Link each weakness to a mistake tag to auto-count weekly/monthly occurrences
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showForm) {
              setShowForm(false);
              resetForm();
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showForm ? "Cancel" : "Add Weakness"}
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

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-zinc-100">
            {editingId ? "Edit Weakness" : "Log New Weakness"}
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-zinc-400">Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder='e.g. "Impatience on 15M entries"'
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as WeaknessStatus)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="improving">Improving</option>
                <option value="fixed">Fixed</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">
                First Noticed
              </label>
              <input
                type="date"
                value={firstNoticedDate}
                onChange={(e) => setFirstNoticedDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">
                Linked Mistake Tag (for auto-counting)
              </label>
              <select
                value={linkedMistakeTag}
                onChange={(e) => setLinkedMistakeTag(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              >
                <option value="">None (manual tracking)</option>
                {availableMistakeTags.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">Trigger</label>
              <input
                type="text"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value)}
                placeholder="What sets this off? (e.g. missing an initial move)"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the pattern objectively..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">
                Action Plan
              </label>
              <textarea
                rows={2}
                value={actionPlan}
                onChange={(e) => setActionPlan(e.target.value)}
                placeholder="Specific rule or fix to prevent it..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {editingId ? "Update Weakness" : "Save Weakness"}
            </button>
          </div>
        </form>
      )}

      {/* Weekly Progress Chart */}
      <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-zinc-100">
            8-Week Mistake &amp; Weakness Trend
          </h3>
          <p className="text-xs text-zinc-500">
            Weekly count of mistake tags logged on closed trades (lower trend = improvement)
          </p>
        </div>

        <div className="h-48 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklySeries} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="weekLabel"
                tick={{ fill: "#a1a1aa", fontSize: 11 }}
                axisLine={{ stroke: "#3f3f46" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#71717a", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={32}
              />
              <Tooltip content={<WeeklyMistakeTooltip />} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Bar
                dataKey="totalCount"
                name="All Mistakes"
                fill="#52525b"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="linkedCount"
                name="Linked Weaknesses"
                fill="#f43f5e"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Weaknesses cards */}
      {weaknesses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center">
          <p className="text-sm text-zinc-400">
            No weaknesses tracked yet. Add recurring habits like &ldquo;early entry&rdquo; or &ldquo;revenge trade&rdquo; and link them to mistake tags.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {weaknesses.map((w) => {
            const counts = w.linked_mistake_tag
              ? countMistakeOccurrences({
                  trades: closedTrades,
                  mistakeTag: w.linked_mistake_tag,
                  timezone,
                })
              : null;

            return (
              <div
                key={w.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-100">
                        {w.title}
                      </h3>
                      <p className="text-[11px] text-zinc-500">
                        First noticed: {w.first_noticed_date}
                        {w.linked_mistake_tag && (
                          <span className="ml-2 rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                            Tag: {w.linked_mistake_tag}
                          </span>
                        )}
                      </p>
                    </div>

                    <select
                      aria-label={`Status for ${w.title}`}
                      value={w.status}
                      onChange={(e) =>
                        void handleStatusChange(w, e.target.value as WeaknessStatus)
                      }
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold focus:outline-none ${STATUS_BADGE[w.status]}`}
                    >
                      <option value="active">Active</option>
                      <option value="improving">Improving</option>
                      <option value="fixed">Fixed</option>
                    </select>
                  </div>

                  {w.description && (
                    <p className="text-xs text-zinc-300">{w.description}</p>
                  )}
                  {w.trigger && (
                    <p className="text-xs text-zinc-400">
                      <span className="text-zinc-500">Trigger:</span> {w.trigger}
                    </p>
                  )}
                  {w.action_plan && (
                    <p className="text-xs text-emerald-300/90">
                      <span className="text-zinc-500">Action plan:</span>{" "}
                      {w.action_plan}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
                  {counts ? (
                    <div className="flex flex-wrap gap-3 font-mono text-[11px] text-zinc-400">
                      <span>7d: {counts.last7DaysCount}</span>
                      <span>30d: {counts.last30DaysCount}</span>
                      <span>All: {counts.allTimeCount}</span>
                      <span
                        className={
                          counts.totalR < 0 ? "text-rose-400" : "text-zinc-300"
                        }
                      >
                        {counts.totalR > 0 ? "+" : ""}
                        {counts.totalR.toFixed(2)}R
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-zinc-500">
                      No linked tag
                    </span>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(w)}
                      aria-label={`Edit ${w.title}`}
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(w.id)}
                      aria-label={`Delete ${w.title}`}
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
