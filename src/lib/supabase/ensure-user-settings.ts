import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, UserSettingsRow } from "@/types/database";

export const DEFAULT_TIMEZONE = "Africa/Nairobi";
export const DEFAULT_BREAKEVEN_THRESHOLD_USD = 0.5;

export const DEFAULT_PIP_SIZES: Record<string, number> = {
  XAUUSD: 0.1,
  EURUSD: 0.0001,
  GBPAUD: 0.0001,
};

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
