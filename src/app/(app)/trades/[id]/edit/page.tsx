import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_MISTAKE_TAGS,
  DEFAULT_PIP_SIZES,
  ensureUserSettings,
  resolveChecklistItems,
  resolveEntryTypes,
} from "@/lib/supabase/ensure-user-settings";
import { getAccountsWithBalances } from "@/lib/accounts/account-balances";
import { TradeForm } from "@/components/trades/trade-form";

type EditTradePageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditTradePage({ params }: EditTradePageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [tradeRes, accountsRes, settings] = await Promise.all([
    supabase.from("trades").select("*").eq("id", id).maybeSingle(),
    getAccountsWithBalances(supabase),
    user ? ensureUserSettings(supabase, user.id) : Promise.resolve(null),
  ]);

  if (tradeRes.error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
      >
        Failed to load trade: {tradeRes.error.message}
      </div>
    );
  }

  if (!tradeRes.data) {
    notFound();
  }

  if (accountsRes.error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
      >
        Failed to load accounts: {accountsRes.error}
      </div>
    );
  }

  return (
    <TradeForm
      mode="edit"
      accounts={accountsRes.accounts}
      defaultAccountId={tradeRes.data.account_id}
      pipSizeMap={settings?.pip_size_per_symbol ?? DEFAULT_PIP_SIZES}
      maxRiskPerTradeUsd={
        settings ? Number(settings.max_risk_per_trade_usd) : 50
      }
      availableMistakeTags={
        settings?.custom_mistake_tags ?? DEFAULT_MISTAKE_TAGS
      }
      userId={user?.id}
      availableEntryTypes={resolveEntryTypes(settings?.custom_entry_types)}
      availableChecklistItems={resolveChecklistItems(
        settings?.custom_checklist_items
      )}
      initialTrade={tradeRes.data}
    />
  );
}
