import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_BREAKEVEN_THRESHOLD_USD,
  DEFAULT_TIMEZONE,
  ensureUserSettings,
} from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import {
  DASHBOARD_TRADE_SELECT_COLS,
  resolveTimezone,
  type DashboardTradeInput,
} from "@/lib/trading/calculations";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const [accountsResult, settings, rulesResult, weaknessesResult] =
    await Promise.all([
      supabase
        .from("accounts")
        .select("*")
        .order("created_at", { ascending: true }),
      ensureUserSettings(supabase, user.id),
      supabase
        .from("rules_to_remember")
        .select("*")
        .eq("active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(3),
      supabase
        .from("weaknesses")
        .select("*")
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1),
    ]);

  const accounts = accountsResult.data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);
  const timezone = resolveTimezone(settings?.timezone ?? DEFAULT_TIMEZONE);
  const breakevenThresholdUsd = Number(
    settings?.breakeven_threshold_usd ?? DEFAULT_BREAKEVEN_THRESHOLD_USD
  );
  const maxRiskPerTradeUsd = Number(settings?.max_risk_per_trade_usd ?? 50);
  const maxDailyLossUsd = Number(settings?.max_daily_loss_usd ?? 100);
  const maxTradesPerDay = Number(settings?.max_trades_per_day ?? 3);

  let initialTrades: DashboardTradeInput[] = [];
  let initialOpenTrades: DashboardTradeInput[] = [];
  let initialHasSampleTrades = false;
  let initialSymbols: string[] = ["XAUUSD", "EURUSD", "GBPAUD"];
  let sumReal = 0;
  let sumAll = 0;
  let initialError: string | null = accountsResult.error?.message ?? null;

  if (activeAccount) {
    const [closedRes, openRes] = await Promise.all([
      supabase
        .from("trades")
        .select(DASHBOARD_TRADE_SELECT_COLS)
        .eq("account_id", activeAccount.id)
        .not("close_time", "is", null)
        .not("pnl_usd", "is", null)
        .order("close_time", { ascending: true }),
      supabase
        .from("trades")
        .select(DASHBOARD_TRADE_SELECT_COLS)
        .eq("account_id", activeAccount.id)
        .is("close_time", null)
        .order("open_time", { ascending: true }),
    ]);

    if (closedRes.error) {
      initialError = closedRes.error.message;
    } else if (closedRes.data) {
      initialTrades = closedRes.data as DashboardTradeInput[];
      const symSet = new Set<string>(initialSymbols);
      for (const t of initialTrades) {
        if (t.symbol) symSet.add(t.symbol);
        const pnl = t.pnl_usd ?? 0;
        sumAll += pnl;
        if (t.is_sample) {
          initialHasSampleTrades = true;
        } else {
          sumReal += pnl;
        }
      }
      initialSymbols = Array.from(symSet).sort((a, b) => a.localeCompare(b));
    }

    if (!openRes.error && openRes.data) {
      initialOpenTrades = openRes.data as DashboardTradeInput[];
    }
  }

  return (
    <DashboardClient
      key={activeAccount?.id ?? "no-account"}
      userId={user.id}
      activeAccount={activeAccount}
      timezone={timezone}
      breakevenThresholdUsd={breakevenThresholdUsd}
      maxRiskPerTradeUsd={maxRiskPerTradeUsd}
      maxDailyLossUsd={maxDailyLossUsd}
      maxTradesPerDay={maxTradesPerDay}
      topRules={rulesResult.data ?? []}
      topWeakness={weaknessesResult.data?.[0] ?? null}
      initialTrades={initialTrades}
      initialOpenTrades={initialOpenTrades}
      initialHasSampleTrades={initialHasSampleTrades}
      initialSymbols={initialSymbols}
      initialAccountNetClosedPnlReal={Math.round(sumReal * 100) / 100}
      initialAccountNetClosedPnlAll={Math.round(sumAll * 100) / 100}
      initialError={initialError}
    />
  );
}
