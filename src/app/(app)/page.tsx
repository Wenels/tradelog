import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_BREAKEVEN_THRESHOLD_USD,
  DEFAULT_TIMEZONE,
  ensureUserSettings,
} from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import {
  resolveTimezone,
  type DashboardTradeInput,
} from "@/lib/trading/calculations";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

const TRADE_SELECT_COLS =
  "id, symbol, direction, open_time, close_time, pnl_usd, risk_usd, r_multiple, session, entry_type, is_sample";

export default async function DashboardPage() {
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

  let initialTrades: DashboardTradeInput[] = [];
  let initialHasSampleTrades = false;
  let initialSymbols: string[] = ["XAUUSD", "EURUSD", "GBPAUD"];
  let sumReal = 0;
  let sumAll = 0;
  let initialError: string | null = accountsResult.error?.message ?? null;

  if (activeAccount) {
    const { data: tradesData, error: tradesErr } = await supabase
      .from("trades")
      .select(TRADE_SELECT_COLS)
      .eq("account_id", activeAccount.id)
      .not("close_time", "is", null)
      .not("pnl_usd", "is", null)
      .order("close_time", { ascending: true });

    if (tradesErr) {
      initialError = tradesErr.message;
    } else if (tradesData) {
      initialTrades = tradesData as DashboardTradeInput[];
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
  }

  return (
    <DashboardClient
      key={activeAccount?.id ?? "no-account"}
      userId={user.id}
      activeAccount={activeAccount}
      timezone={timezone}
      breakevenThresholdUsd={breakevenThresholdUsd}
      initialTrades={initialTrades}
      initialHasSampleTrades={initialHasSampleTrades}
      initialSymbols={initialSymbols}
      initialAccountNetClosedPnlReal={Math.round(sumReal * 100) / 100}
      initialAccountNetClosedPnlAll={Math.round(sumAll * 100) / 100}
      initialError={initialError}
    />
  );
}
