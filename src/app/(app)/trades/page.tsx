import { createClient } from "@/lib/supabase/server";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import { TradesTable } from "@/components/trades/trades-table";

export default async function TradesPage() {
  const supabase = await createClient();

  const [tradesRes, accountsRes] = await Promise.all([
    supabase
      .from("trades")
      .select("*")
      .order("open_time", { ascending: false }),
    supabase
      .from("accounts")
      .select("*")
      .order("created_at", { ascending: true }),
  ]);

  if (tradesRes.error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
      >
        Failed to load trades: {tradesRes.error.message}
      </div>
    );
  }

  const accounts = accountsRes.data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);

  return (
    <TradesTable
      trades={tradesRes.data ?? []}
      accounts={accounts}
      activeAccountId={activeAccount?.id ?? null}
    />
  );
}
