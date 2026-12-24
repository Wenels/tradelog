import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ChecklistConfigItem,
  Database,
  UserSettingsRow,
} from "@/types/database";

export const DEFAULT_TIMEZONE = "Africa/Nairobi";
export const DEFAULT_BREAKEVEN_THRESHOLD_USD = 0.5;

export const DEFAULT_PIP_SIZES: Record<string, number> = {
  XAUUSD: 0.1,
  EURUSD: 0.0001,
  GBPAUD: 0.0001,
};

export const DEFAULT_ENTRY_TYPES: string[] = [
  "FVG",
  "Breaker Block",
  "Order Block",
  "Supply-Demand",
  "Other",
];

export const DEFAULT_CHECKLIST_ITEMS: ChecklistConfigItem[] = [
  { key: "htf_bias_confirmed", label: "4H bias confirmed" },
  { key: "m15_bos", label: "15M Break of Structure (BOS)" },
  {
    key: "zone_premium_discount",
    label: "Zone in premium (sell) / discount (buy)",
  },
  { key: "not_ranging", label: "Not a ranging market" },
  {
    key: "sl_at_invalidation",
    label: "SL placed at structural invalidation",
  },
];

export function resolveEntryTypes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_ENTRY_TYPES];
  const cleaned = Array.from(
    new Set(
      raw
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim())
        .filter((v) => v.length > 0)
    )
  );
  return cleaned.length > 0 ? cleaned : [...DEFAULT_ENTRY_TYPES];
}

export function resolveChecklistItems(raw: unknown): ChecklistConfigItem[] {
  if (!Array.isArray(raw)) return [...DEFAULT_CHECKLIST_ITEMS];
  const seen = new Set<string>();
  const items: ChecklistConfigItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as { key?: unknown; label?: unknown };
    const key = typeof obj.key === "string" ? obj.key.trim() : "";
    const label = typeof obj.label === "string" ? obj.label.trim() : "";
    if (!key || !label || seen.has(key)) continue;
    seen.add(key);
    items.push({ key, label });
  }
  return items.length > 0 ? items : [...DEFAULT_CHECKLIST_ITEMS];
}

export const DEFAULT_MISTAKE_TAGS: string[] = [
  "early entry",
  "moved SL",
  "closed too early",
  "held too long",
  "revenge trade",
  "FOMO entry",
  "oversized lot",
  "ignored 4H bias",
  "traded in range",
  "re-entered right after a close",
  "skipped checklist",
];

/**
 * Ensures a user_settings row exists for the signed-in user.
 * Handles accounts created before the handle_new_user() trigger was installed.
 */
export async function ensureUserSettings(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<UserSettingsRow | null> {
  const { data: existing, error: selectError } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (selectError) {
    return null;
  }

  if (existing) {
    return existing;
  }

  const { data: created, error: insertError } = await supabase
    .from("user_settings")
    .upsert(
      {
        user_id: userId,
        max_risk_per_trade_usd: 50,
        max_daily_loss_usd: 100,
        max_trades_per_day: 3,
        timezone: DEFAULT_TIMEZONE,
        breakeven_threshold_usd: DEFAULT_BREAKEVEN_THRESHOLD_USD,
        pip_size_per_symbol: DEFAULT_PIP_SIZES,
        custom_mistake_tags: DEFAULT_MISTAKE_TAGS,
        custom_entry_types: DEFAULT_ENTRY_TYPES,
        custom_checklist_items: DEFAULT_CHECKLIST_ITEMS,
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  if (insertError) {
    return null;
  }

  return created;
}
