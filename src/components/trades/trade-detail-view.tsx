"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  Edit3,
  Loader2,
  Trash2,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import type {
  AccountRow,
  ChecklistConfigItem,
  PipSizeMap,
  TradeRow,
} from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import { formatChecklistItemLabel, getPipSize } from "@/lib/trading/calculations";
import { DEFAULT_CHECKLIST_ITEMS } from "@/lib/supabase/ensure-user-settings";
import { deleteAllScreenshotsForTrade } from "@/lib/screenshots/storage";
import { ScreenshotGallery } from "@/components/screenshots/screenshot-gallery";
import { ScreenshotUploader } from "@/components/screenshots/screenshot-uploader";
import { CollapsibleSection } from "@/components/ui/collapsible-section";
import { setPersistedBooleans } from "@/lib/ui/use-persisted-state";

const DETAIL_SECTION_KEYS = [
  "tradelog:detail:execution",
  "tradelog:detail:context",
  "tradelog:detail:management",
  "tradelog:detail:checklist",
  "tradelog:detail:psychology",
  "tradelog:detail:screenshots",
] as const;

type TradeDetailViewProps = {
  trade: TradeRow;
  account: AccountRow | null;
  pipSizeMap: PipSizeMap;
  availableChecklistItems?: ChecklistConfigItem[];
  userId: string;
};

function formatDT(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function FieldRow({
  label,
  value,
  mono = false,
  muted = false,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-zinc-800/60 py-2.5 last:border-0">
      <span className="shrink-0 text-xs text-zinc-500">{label}</span>
      <span
        className={`text-right text-sm ${mono ? "font-mono" : ""} ${muted ? "text-zinc-400" : "text-zinc-200"}`}
      >
        {value}
      </span>
    </div>
  );
}

function Tag({
  text,
  variant = "default",
}: {
  text: string;
  variant?: "default" | "mistake" | "emotion" | "good";
}) {
  const cls = {
    default: "border-zinc-700 bg-zinc-800 text-zinc-300",
    mistake: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    emotion: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    good: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  }[variant];
  return (
    <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>
      {text}
    </span>
  );
}

export function TradeDetailView({
  trade,
  account,
  pipSizeMap,
  availableChecklistItems,
  userId,
}: TradeDetailViewProps) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [galleryKey, setGalleryKey] = useState(0);
  const [, startTransition] = useTransition();

  const pipSize = getPipSize(trade.symbol, pipSizeMap);
  const isWin = trade.pnl_usd != null && trade.pnl_usd > 0;
  const isLoss = trade.pnl_usd != null && trade.pnl_usd < 0;
  const isOpen = trade.pnl_usd == null && trade.close_time == null;

  async function handleDelete() {
    if (
      !window.confirm(
        "Delete this trade and all its screenshots permanently? This cannot be undone."
      )
    ) {
      return;
    }
    setDeleting(true);
    setErrorMessage(null);
    try {
      const supabase = createClient();

      // 1. Delete screenshots from storage and DB first
      const screenshotError = await deleteAllScreenshotsForTrade(supabase, trade.id);
      if (screenshotError) {
        setErrorMessage(`Screenshot cleanup failed: ${screenshotError}`);
        return;
      }

      // 2. Delete the trade row
      const { error } = await supabase.from("trades").delete().eq("id", trade.id);
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      startTransition(() => {
        router.push("/trades");
        router.refresh();
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to delete trade.");
    } finally {
      setDeleting(false);
    }
  }

  const rColor =
    trade.r_multiple == null
      ? "text-zinc-400"
      : trade.r_multiple > 0
      ? "text-emerald-400"
      : trade.r_multiple < 0
      ? "text-rose-400"
      : "text-zinc-300";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <Link
              href="/trades"
              className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-200"
            >
              <ArrowLeft className="h-4 w-4" />
              Trades
            </Link>
            <span className="text-zinc-700">/</span>
            <span className="font-mono text-sm font-semibold text-zinc-200">
              {trade.symbol}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
              {trade.symbol}
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-sm font-bold ${
                trade.direction === "buy"
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-rose-500/15 text-rose-400"
              }`}
            >
              {trade.direction === "buy" ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
              {trade.direction.toUpperCase()}
            </span>
            {isOpen ? (
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-300">
                OPEN
              </span>
            ) : isWin ? (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                WIN
              </span>
            ) : isLoss ? (
              <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400">
                LOSS
              </span>
            ) : (
              <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-300">
                BE
              </span>
            )}
            {trade.is_sample && (
              <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-[11px] text-zinc-400">
                Sample Data
              </span>
            )}
          </div>
          {account && (
            <p className="mt-1 text-xs text-zinc-400">
              {account.name} · {account.type.toUpperCase()} · {account.broker}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const updates: Record<string, boolean> = {};
              for (const k of DETAIL_SECTION_KEYS) updates[k] = true;
              setPersistedBooleans(updates);
            }}
            title="Expand all sections"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Expand All</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const updates: Record<string, boolean> = {};
              for (const k of DETAIL_SECTION_KEYS) updates[k] = false;
              setPersistedBooleans(updates);
            }}
            title="Collapse all sections"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Collapse All</span>
          </button>
          <Link
            href={`/trades/${trade.id}/edit`}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </Link>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
          >
            {deleting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            Delete
          </button>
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

      {/* Key metrics banner */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">R-Multiple</p>
          <p className={`mt-1 font-mono text-2xl font-bold ${rColor}`}>
            {trade.r_multiple != null
              ? `${trade.r_multiple > 0 ? "+" : ""}${trade.r_multiple.toFixed(2)}R`
              : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">Net P&L</p>
          <p
            className={`mt-1 font-mono text-2xl font-bold ${
              isWin ? "text-emerald-400" : isLoss ? "text-rose-400" : "text-zinc-300"
            }`}
          >
            {trade.pnl_usd != null
              ? `${trade.pnl_usd > 0 ? "+" : trade.pnl_usd < 0 ? "-" : ""}$${Math.abs(trade.pnl_usd).toFixed(2)}`
              : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">Dollar Risk</p>
          <p className="mt-1 font-mono text-2xl font-bold text-zinc-100">
            {trade.risk_usd != null ? `$${Number(trade.risk_usd).toFixed(2)}` : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">SL Distance</p>
          <p className="mt-1 font-mono text-2xl font-bold text-zinc-100">
            {trade.sl_pips != null ? `${trade.sl_pips} pips` : "—"}
          </p>
          <p className="text-[11px] text-zinc-500">pip size: {pipSize}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Execution */}
        <CollapsibleSection
          title="Execution"
          storageKey="tradelog:detail:execution"
          defaultOpen
          summary={
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {Number(trade.lot_size).toFixed(2)} lots
            </span>
          }
        >
          <div>
            <FieldRow label="Lot Size" value={`${Number(trade.lot_size).toFixed(2)}`} mono />
            <FieldRow label="Entry Price" value={trade.entry_price} mono />
            <FieldRow label="Stop Loss" value={trade.stop_loss ?? "—"} mono />
            <FieldRow label="Take Profit" value={trade.take_profit ?? "—"} mono />
            <FieldRow label="Exit Price" value={trade.exit_price ?? "—"} mono />
            <FieldRow label="Open Time" value={formatDT(trade.open_time)} />
            <FieldRow
              label="Close Time"
              value={
                trade.close_time
                  ? formatDT(trade.close_time)
                  : trade.pnl_usd != null
                  ? "Not set (grouped by Open Time)"
                  : "—"
              }
              muted={!trade.close_time}
            />
            <FieldRow
              label="TP / Planned R:R"
              value={
                trade.tp_pips != null && trade.sl_pips != null && trade.sl_pips > 0
                  ? `${trade.tp_pips} pips · 1:${(trade.tp_pips / trade.sl_pips).toFixed(1)}`
                  : trade.tp_pips != null
                  ? `${trade.tp_pips} pips`
                  : "—"
              }
              mono
            />
          </div>
        </CollapsibleSection>

        {/* System Context */}
        <CollapsibleSection
          title="System Context"
          storageKey="tradelog:detail:context"
          defaultOpen
          summary={
            <>
              <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                {trade.entry_type ?? "Untagged"}
              </span>
              {trade.session && (
                <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                  {trade.session}
                </span>
              )}
            </>
          }
        >
          <div>
            <FieldRow
              label="Session"
              value={trade.session ?? <span className="text-amber-400 text-xs">Untagged</span>}
            />
            <FieldRow
              label="4H Bias"
              value={
                trade.htf_bias ? (
                  <span
                    className={trade.htf_bias === "bullish" ? "text-emerald-400" : "text-rose-400"}
                  >
                    {trade.htf_bias.charAt(0).toUpperCase() + trade.htf_bias.slice(1)}
                  </span>
                ) : (
                  <span className="text-amber-400 text-xs">Untagged</span>
                )
              }
            />
            <FieldRow
              label="4H Bias Flip Recent"
              value={
                trade.bias_flip_recent ? (
                  <span className="text-amber-400">Yes — bias flipped within 3 days</span>
                ) : (
                  "No"
                )
              }
            />
            <FieldRow
              label="15M Entry Type"
              value={trade.entry_type ?? <span className="text-amber-400 text-xs">Untagged</span>}
            />
            <FieldRow
              label="Zone Correct"
              value={
                trade.zone_correct ? (
                  <span className="text-emerald-400">Premium (sell) / Discount (buy) ✓</span>
                ) : (
                  <span className="text-zinc-500">Not confirmed</span>
                )
              }
            />
            <FieldRow
              label="TP at Liquidity"
              value={trade.liquidity_target ? "Yes" : "No"}
            />
          </div>
        </CollapsibleSection>

        {/* Management */}
        <CollapsibleSection
          title="Trade Management"
          storageKey="tradelog:detail:management"
          defaultOpen
          summary={
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                trade.followed_plan
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-zinc-800 text-zinc-400"
              }`}
            >
              {trade.followed_plan ? "Followed Plan" : "Broke Plan"}
            </span>
          }
        >
          <div className="space-y-2">
            {[
              { label: "Moved SL to Breakeven", value: trade.be_hit },
              { label: "Partial Taken (~100 pips)", value: trade.partial_taken },
              { label: "Price Reached TP After Exit", value: trade.reached_tp_after_exit },
              { label: "Followed Plan", value: trade.followed_plan },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center gap-2 text-sm">
                {value ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <XCircle className="h-4 w-4 text-zinc-700" />
                )}
                <span className={value ? "text-zinc-200" : "text-zinc-500"}>{label}</span>
              </div>
            ))}
          </div>
        </CollapsibleSection>

        {/* Checklist */}
        <CollapsibleSection
          title="Pre-Trade Checklist"
          storageKey="tradelog:detail:checklist"
          defaultOpen
          summary={
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                trade.checklist_passed
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-zinc-800 text-zinc-400"
              }`}
            >
              {trade.checklist_passed ? "Passed" : "Incomplete"}
            </span>
          }
        >
          <div className="space-y-2">
            {(() => {
              const base = availableChecklistItems?.length
                ? availableChecklistItems
                : DEFAULT_CHECKLIST_ITEMS;
              const items: ChecklistConfigItem[] = [...base];
              const storedMap = (trade.checklist_items ?? {}) as Record<
                string,
                boolean | undefined
              >;
              for (const k of Object.keys(storedMap)) {
                if (!items.some((item) => item.key === k)) {
                  items.push({
                    key: k,
                    label: formatChecklistItemLabel(k, items),
                  });
                }
              }
              return items.map(({ key, label }) => {
                const checked = Boolean(storedMap[key]);
                return (
                  <div key={key} className="flex items-center gap-2 text-sm">
                    {checked ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-zinc-700" />
                    )}
                    <span className={checked ? "text-zinc-200" : "text-zinc-500"}>
                      {label}
                    </span>
                  </div>
                );
              });
            })()}
          </div>
        </CollapsibleSection>
      </div>

      {/* Tags & Notes */}
      {(trade.mental_state_before != null ||
        trade.mistake_tags.length > 0 ||
        trade.emotion_tags_before.length > 0 ||
        trade.emotion_tags_after.length > 0 ||
        trade.what_i_felt_during ||
        trade.mistake_explanation ||
        trade.lesson_learned ||
        trade.notes) && (
        <CollapsibleSection
          title="Psychology & Notes"
          storageKey="tradelog:detail:psychology"
          defaultOpen
          summary={
            <>
              {trade.mental_state_before != null && (
                <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                  State {trade.mental_state_before}/5
                </span>
              )}
              {trade.mistake_tags.length > 0 && (
                <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] text-rose-300">
                  {trade.mistake_tags.length} mistake{trade.mistake_tags.length === 1 ? "" : "s"}
                </span>
              )}
            </>
          }
        >
          <div className="space-y-3">
            {trade.mental_state_before != null && (
              <div>
                <p className="mb-1 text-xs text-zinc-500">Mental State Before Entry</p>
                <span className="inline-block rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 font-mono text-xs text-zinc-200">
                  {trade.mental_state_before} / 5
                </span>
              </div>
            )}
            {trade.mistake_tags.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs text-zinc-500">Mistake Tags</p>
                <div className="flex flex-wrap gap-1.5">
                  {trade.mistake_tags.map((tag) => (
                    <Tag key={tag} text={tag} variant="mistake" />
                  ))}
                </div>
              </div>
            )}
            {trade.emotion_tags_before.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs text-zinc-500">Emotions Before</p>
                <div className="flex flex-wrap gap-1.5">
                  {trade.emotion_tags_before.map((tag) => (
                    <Tag key={tag} text={tag} variant="emotion" />
                  ))}
                </div>
              </div>
            )}
            {trade.emotion_tags_after.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs text-zinc-500">Emotions After</p>
                <div className="flex flex-wrap gap-1.5">
                  {trade.emotion_tags_after.map((tag) => (
                    <Tag key={tag} text={tag} variant="default" />
                  ))}
                </div>
              </div>
            )}
            {trade.notes && (
              <div>
                <p className="mb-1.5 text-xs text-zinc-500">Notes</p>
                <p className="whitespace-pre-wrap text-sm text-zinc-300">{trade.notes}</p>
              </div>
            )}
            {trade.what_i_felt_during && (
              <div>
                <p className="mb-1.5 text-xs text-zinc-500">What I Felt During the Trade</p>
                <p className="whitespace-pre-wrap text-sm text-zinc-300">{trade.what_i_felt_during}</p>
              </div>
            )}
            {trade.mistake_explanation && (
              <div>
                <p className="mb-1.5 text-xs text-zinc-500">Mistake Explanation</p>
                <p className="whitespace-pre-wrap text-sm text-zinc-300">{trade.mistake_explanation}</p>
              </div>
            )}
            {trade.lesson_learned && (
              <div>
                <p className="mb-1.5 text-xs text-zinc-500">Lesson Learned</p>
                <p className="whitespace-pre-wrap text-sm font-medium text-emerald-300">
                  {trade.lesson_learned}
                </p>
              </div>
            )}
          </div>
        </CollapsibleSection>
      )}

      {/* Screenshots */}
      <CollapsibleSection
        title="Screenshots"
        subtitle="Click any screenshot to zoom, inspect, or paste new ones below"
        storageKey="tradelog:detail:screenshots"
        defaultOpen
      >
        {/* Gallery */}
        <ScreenshotGallery
          tradeId={trade.id}
          refreshKey={galleryKey}
          onDeleted={() => setGalleryKey((k) => k + 1)}
        />

        {/* Upload section */}
        <div className="mt-6 border-t border-zinc-800 pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Add screenshots
          </p>
          {userId ? (
            <ScreenshotUploader
              tradeId={trade.id}
              userId={userId}
              onUploaded={() => setGalleryKey((k) => k + 1)}
            />
          ) : (
            <p className="text-sm text-zinc-500">Loading…</p>
          )}
        </div>
      </CollapsibleSection>
    </div>
  );
}
