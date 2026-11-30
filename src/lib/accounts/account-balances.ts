import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountRow, Database } from "@/types/database";
import { roundTo } from "@/lib/trading/calculations";

export type AccountWithBalance = AccountRow & {
  closed_pnl_usd: number;
  current_balance: number;
};

export async function getAccountsWithBalances(
  supabase: SupabaseClient<Database>
): Promise<{ accounts: AccountWithBalance[]; error: string | null }> {
  const [accountsRes, tradesRes] = await Promise.all([
    supabase
      .from("accounts")
      .select("*")
      .order("created_at", { ascending: true }),
    supabase
      .from("trades")
      .select("account_id, pnl_usd")
      .not("pnl_usd", "is", null),
  ]);

  if (accountsRes.error) {
    return { accounts: [], error: accountsRes.error.message };
  }

  const pnlByAccount = new Map<string, number>();
  for (const row of tradesRes.data ?? []) {
    if (row.pnl_usd == null) continue;
    const prev = pnlByAccount.get(row.account_id) ?? 0;
    pnlByAccount.set(row.account_id, prev + Number(row.pnl_usd));
  }

  const accounts: AccountWithBalance[] = (accountsRes.data ?? []).map(
    (acc) => {
      const closedPnl = roundTo(pnlByAccount.get(acc.id) ?? 0, 2);
      const startBal = Number(acc.starting_balance);
      return {
        ...acc,
        starting_balance: startBal,
        closed_pnl_usd: closedPnl,
        current_balance: roundTo(startBal + closedPnl, 2),
      };
    }
  );

  return { accounts, error: null };
}
