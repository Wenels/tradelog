import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_BREAKEVEN_THRESHOLD_USD,
  DEFAULT_MISTAKE_TAGS,
  DEFAULT_PIP_SIZES,
  DEFAULT_TIMEZONE,
  ensureUserSettings,
  resolveChecklistItems,
  resolveEntryTypes,
} from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import { getAccountsWithBalances } from "@/lib/accounts/account-balances";
import {
  GUARDRAIL_TRADE_SELECT_COLS,
  resolveTimezone,
  type DashboardTradeInput,
} from "@/lib/trading/calculations";
import { TradeForm } from "@/components/trades/trade-form";

type NewTradePageProps = {
  searchParams: Promise<{
    symbol?: string;
    entry?: string;
    sl?: string;
    lot?: string;
  }>;
};

export default async function NewTradePage({ searchParams }: NewTradePageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ accounts, error }, settings, rulesRes, weaknessesRes, tradesRes] =
    await Promise.all([
      getAccountsWithBalances(supabase),
      user ? ensureUserSettings(supabase, user.id) : Promise.resolve(null),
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
      supabase
        .from("trades")
        .select(`account_id, ${GUARDRAIL_TRADE_SELECT_COLS}`)
        .eq("is_sample", false)
        .order("close_time", { ascending: true }),
    ]);

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
      >
        Failed to load accounts: {error}
      </div>
    );
  }

  const activeAccount = await resolveActiveAccount(accounts);
  const accountTrades = (tradesRes.data ?? []) as Array<
    DashboardTradeInput & { account_id: string }
  >;

  return (
    <TradeForm
      mode="create"
      accounts={accounts}
      defaultAccountId={activeAccount?.id ?? null}
      pipSizeMap={settings?.pip_size_per_symbol ?? DEFAULT_PIP_SIZES}
      maxRiskPerTradeUsd={
        settings ? Number(settings.max_risk_per_trade_usd) : 50
      }
      maxDailyLossUsd={settings ? Number(settings.max_daily_loss_usd) : 100}
      maxTradesPerDay={settings ? Number(settings.max_trades_per_day) : 3}
      timezone={resolveTimezone(settings?.timezone ?? DEFAULT_TIMEZONE)}
      breakevenThresholdUsd={
        settings
          ? Number(settings.breakeven_threshold_usd)
          : DEFAULT_BREAKEVEN_THRESHOLD_USD
      }
      availableMistakeTags={
        settings?.custom_mistake_tags ?? DEFAULT_MISTAKE_TAGS
      }
      userId={user?.id}
      availableEntryTypes={resolveEntryTypes(settings?.custom_entry_types)}
      availableChecklistItems={resolveChecklistItems(
        settings?.custom_checklist_items
      )}
      topRules={rulesRes.data ?? []}
      topWeakness={weaknessesRes.data?.[0] ?? null}
      guardrailTrades={accountTrades}
      prefill={{
        symbol: params.symbol,
        entry: params.entry,
        sl: params.sl,
        lot: params.lot,
      }}
    />
  );
}
