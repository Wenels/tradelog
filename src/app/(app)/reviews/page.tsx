import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_BREAKEVEN_THRESHOLD_USD,
  DEFAULT_TIMEZONE,
  ensureUserSettings,
} from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import {
  REVIEW_TRADE_SELECT_COLS,
  resolveTimezone,
  type ReviewTradeInput,
} from "@/lib/trading/calculations";
import { ReviewsClient } from "@/components/reviews/reviews-client";

export default async function ReviewsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const [accountsRes, settings, reviewsRes, reflectionsRes] = await Promise.all(
    [
      supabase
        .from("accounts")
        .select("*")
        .order("created_at", { ascending: true }),
      ensureUserSettings(supabase, user.id),
      supabase
        .from("daily_reviews")
        .select("*")
        .order("date", { ascending: false }),
      supabase
        .from("journal_entries")
        .select("*")
        .eq("type", "weekly reflection")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false }),
    ]
  );

  const accounts = accountsRes.data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);
  const timezone = resolveTimezone(settings?.timezone ?? DEFAULT_TIMEZONE);
  const breakevenThresholdUsd = Number(
    settings?.breakeven_threshold_usd ?? DEFAULT_BREAKEVEN_THRESHOLD_USD
  );

  let initialTrades: ReviewTradeInput[] = [];
  let initialError: string | null =
    accountsRes.error?.message ??
    reviewsRes.error?.message ??
    reflectionsRes.error?.message ??
    null;

  if (activeAccount) {
    const { data, error } = await supabase
      .from("trades")
      .select(REVIEW_TRADE_SELECT_COLS)
      .eq("account_id", activeAccount.id)
      .not("close_time", "is", null)
      .not("pnl_usd", "is", null)
      .order("close_time", { ascending: true });

    if (error) {
      initialError = error.message;
    } else if (data) {
      initialTrades = data as ReviewTradeInput[];
    }
  }

  return (
    <ReviewsClient
      key={activeAccount?.id ?? "no-account"}
      userId={user.id}
      activeAccount={activeAccount}
      timezone={timezone}
      breakevenThresholdUsd={breakevenThresholdUsd}
      initialTrades={initialTrades}
      initialReviews={reviewsRes.data ?? []}
      initialWeeklyReflections={reflectionsRes.data ?? []}
      initialError={initialError}
    />
  );
}
