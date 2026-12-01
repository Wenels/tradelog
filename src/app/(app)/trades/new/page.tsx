import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_MISTAKE_TAGS,
  DEFAULT_PIP_SIZES,
  ensureUserSettings,
} from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import { getAccountsWithBalances } from "@/lib/accounts/account-balances";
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

  const [{ accounts, error }, settings] = await Promise.all([
    getAccountsWithBalances(supabase),
    user ? ensureUserSettings(supabase, user.id) : Promise.resolve(null),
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

  return (
    <TradeForm
      mode="create"
      accounts={accounts}
      defaultAccountId={activeAccount?.id ?? null}
      pipSizeMap={settings?.pip_size_per_symbol ?? DEFAULT_PIP_SIZES}
      maxRiskPerTradeUsd={
        settings ? Number(settings.max_risk_per_trade_usd) : 50
      }
      availableMistakeTags={
        settings?.custom_mistake_tags ?? DEFAULT_MISTAKE_TAGS
      }
      prefill={{
        symbol: params.symbol,
        entry: params.entry,
        sl: params.sl,
        lot: params.lot,
      }}
    />
  );
}
