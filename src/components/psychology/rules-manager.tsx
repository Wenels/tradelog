"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  CheckCircle2,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import type { RuleToRememberRow } from "@/types/database";
import { createClient } from "@/lib/supabase/client";

type RulesManagerProps = {
  userId: string;
  initialRules: RuleToRememberRow[];
};

export function RulesManager({ userId, initialRules }: RulesManagerProps) {
  const router = useRouter();
  const [rules, setRules] = useState<RuleToRememberRow[]>(initialRules);
  const [ruleText, setRuleText] = useState("");
  const [source, setSource] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleAddRule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ruleText.trim()) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      const supabase = createClient();
      const nextSort =
        rules.length > 0
          ? Math.max(...rules.map((r) => r.sort_order)) + 1
          : 0;
      const { data, error } = await supabase
        .from("rules_to_remember")
        .insert({
          user_id: userId,
          rule_text: ruleText.trim(),
          source: source.trim() || null,
          active: true,
          sort_order: nextSort,
        })
        .select("*")
        .single();
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      setRules((prev) => [...prev, data]);
      setRuleText("");
      setSource("");
      router.refresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to add rule.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(rule: RuleToRememberRow) {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("rules_to_remember")
      .update({ active: !rule.active })
      .eq("id", rule.id)
      .select("*")
      .single();
    if (!error && data) {
      setRules((prev) => prev.map((r) => (r.id === rule.id ? data : r)));
      router.refresh();
    }
  }

  async function moveRule(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= rules.length) return;

    const current = rules[index];
    const target = rules[targetIdx];
    const nextList = [...rules];
    nextList[index] = { ...target, sort_order: index };
    nextList[targetIdx] = { ...current, sort_order: targetIdx };
    setRules(nextList);

    const supabase = createClient();
    await Promise.all([
      supabase
        .from("rules_to_remember")
        .update({ sort_order: index })
        .eq("id", target.id),
      supabase
        .from("rules_to_remember")
        .update({ sort_order: targetIdx })
        .eq("id", current.id),
    ]);
    router.refresh();
  }

  async function deleteRule(id: string) {
    if (!window.confirm("Delete this rule?")) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("rules_to_remember")
      .delete()
      .eq("id", id);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setRules((prev) => prev.filter((r) => r.id !== id));
    router.refresh();
  }

  return (
    <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5 space-y-4">
      <div className="flex items-center gap-2">
        <BookMarked className="h-4 w-4 text-emerald-400" />
        <div>
          <h2 className="text-base font-semibold text-zinc-100">
            Rules to Remember
          </h2>
          <p className="text-xs text-zinc-500">
            Top active rules surface as pre-trade reminders before you enter a setup
          </p>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleAddRule} className="grid gap-2.5 sm:grid-cols-[1fr_220px_auto]">
        <input
          type="text"
          required
          value={ruleText}
          onChange={(e) => setRuleText(e.target.value)}
          placeholder='e.g. "Never enter before 15M candle closes inside the FVG"'
          className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
        />
        <input
          type="text"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Source (optional lesson/trade)"
          className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          Add Rule
        </button>
      </form>

      {rules.length === 0 ? (
        <p className="py-4 text-center text-xs text-zinc-500">
          No rules saved yet. Turn your lessons learned into concrete non-negotiable rules.
        </p>
      ) : (
        <ul className="space-y-2">
          {rules.map((rule, idx) => (
            <li
              key={rule.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 ${
                rule.active
                  ? "border-zinc-800 bg-zinc-950/70"
                  : "border-zinc-900 bg-zinc-950/30 opacity-60"
              }`}
            >
              <div className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => void toggleActive(rule)}
                  aria-label={rule.active ? "Deactivate rule" : "Activate rule"}
                  className="mt-0.5 text-zinc-400 hover:text-emerald-400"
                >
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      rule.active ? "text-emerald-400" : "text-zinc-700"
                    }`}
                  />
                </button>
                <div>
                  <p className="text-sm text-zinc-100">{rule.rule_text}</p>
                  {rule.source && (
                    <p className="text-[11px] text-zinc-500">
                      Source: {rule.source}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void moveRule(idx, -1)}
                  aria-label="Move rule up"
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === rules.length - 1}
                  onClick={() => void moveRule(idx, 1)}
                  aria-label="Move rule down"
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteRule(rule.id)}
                  aria-label="Delete rule"
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
