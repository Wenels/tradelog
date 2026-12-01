import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_BREAKEVEN_THRESHOLD_USD,
  DEFAULT_MISTAKE_TAGS,
  DEFAULT_TIMEZONE,
  ensureUserSettings,
} from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import {
  PSYCHOLOGY_TRADE_SELECT_COLS,
  resolveTimezone,
  type PsychologyTradeInput,
} from "@/lib/trading/calculations";
import { PsychologyClient } from "@/components/psychology/psychology-client";

export default async function PsychologyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const [accountsRes, settings, weaknessesRes, rulesRes] = await Promise.all([
    supabase.from("accounts").select("*").order("created_at", { ascending: true }),
    ensureUserSettings(supabase, user.id),
    supabase
      .from("weaknesses")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("rules_to_remember")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
  ]);

  const accounts = accountsRes.data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);
  const timezone = resolveTimezone(settings?.timezone ?? DEFAULT_TIMEZONE);
  const breakevenThresholdUsd = Number(
    settings?.breakeven_threshold_usd ?? DEFAULT_BREAKEVEN_THRESHOLD_USD
  );
  const availableMistakeTags =
    settings?.custom_mistake_tags ?? DEFAULT_MISTAKE_TAGS;

  let initialTrades: PsychologyTradeInput[] = [];
  let initialHasSampleTrades = false;
  let initialSymbols: string[] = ["XAUUSD", "EURUSD", "GBPAUD"];
  let initialError: string | null =
    accountsRes.error?.message ??
    weaknessesRes.error?.message ??
    rulesRes.error?.message ??
    null;

  if (activeAccount) {
    const { data, error } = await supabase
      .from("trades")
      .select(PSYCHOLOGY_TRADE_SELECT_COLS)
      .eq("account_id", activeAccount.id)
      .not("close_time", "is", null)
      .not("pnl_usd", "is", null)
      .order("close_time", { ascending: true });

    if (error) {
      initialError = error.message;
    } else if (data) {
      initialTrades = data as PsychologyTradeInput[];
      const symSet = new Set<string>(initialSymbols);
      for (const t of initialTrades) {
        if (t.symbol) symSet.add(t.symbol);
        if (t.is_sample) initialHasSampleTrades = true;
      }
      initialSymbols = Array.from(symSet).sort((a, b) => a.localeCompare(b));
    }
  }

  return (
    <PsychologyClient
      key={activeAccount?.id ?? "no-account"}
      userId={user.id}
      activeAccount={activeAccount}
      timezone={timezone}
      breakevenThresholdUsd={breakevenThresholdUsd}
      availableMistakeTags={availableMistakeTags}
      initialTrades={initialTrades}
      initialHasSampleTrades={initialHasSampleTrades}
      initialSymbols={initialSymbols}
      initialWeaknesses={weaknessesRes.data ?? []}
      initialRules={rulesRes.data ?? []}
      initialError={initialError}
    />
  );
}
