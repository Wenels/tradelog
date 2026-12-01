import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_BREAKEVEN_THRESHOLD_USD,
  DEFAULT_TIMEZONE,
  ensureUserSettings,
} from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import {
  ANALYTICS_TRADE_SELECT_COLS,
  resolveTimezone,
  type AnalyticsTradeInput,
} from "@/lib/trading/calculations";
import { AnalyticsClient } from "@/components/analytics/analytics-client";

export default async function AnalyticsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const [accountsResult, settings] = await Promise.all([
    supabase
      .from("accounts")
      .select("*")
      .order("created_at", { ascending: true }),
    ensureUserSettings(supabase, user.id),
  ]);

  const accounts = accountsResult.data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);
  const timezone = resolveTimezone(settings?.timezone ?? DEFAULT_TIMEZONE);
  const breakevenThresholdUsd = Number(
    settings?.breakeven_threshold_usd ?? DEFAULT_BREAKEVEN_THRESHOLD_USD
  );

  let initialTrades: AnalyticsTradeInput[] = [];
  let initialHasSampleTrades = false;
  let initialSymbols: string[] = ["XAUUSD", "EURUSD", "GBPAUD"];
  let initialError: string | null = accountsResult.error?.message ?? null;

  if (activeAccount) {
    const { data, error } = await supabase
      .from("trades")
      .select(ANALYTICS_TRADE_SELECT_COLS)
      .eq("account_id", activeAccount.id)
      .not("close_time", "is", null)
      .not("pnl_usd", "is", null)
      .order("close_time", { ascending: true });

    if (error) {
      initialError = error.message;
    } else if (data) {
      initialTrades = data as AnalyticsTradeInput[];
      const symSet = new Set<string>(initialSymbols);
      for (const t of initialTrades) {
        if (t.symbol) symSet.add(t.symbol);
        if (t.is_sample) initialHasSampleTrades = true;
      }
      initialSymbols = Array.from(symSet).sort((a, b) => a.localeCompare(b));
    }
  }

  return (
    <AnalyticsClient
      key={activeAccount?.id ?? "no-account"}
      activeAccount={activeAccount}
      timezone={timezone}
      breakevenThresholdUsd={breakevenThresholdUsd}
      initialTrades={initialTrades}
      initialHasSampleTrades={initialHasSampleTrades}
      initialSymbols={initialSymbols}
      initialError={initialError}
    />
  );
}
