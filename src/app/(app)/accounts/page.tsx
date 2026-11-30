import { createClient } from "@/lib/supabase/server";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import { AccountsManager } from "@/components/accounts/accounts-manager";

export default async function AccountsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounts")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
      >
        Failed to load accounts: {error.message}
      </div>
    );
  }

  const accounts = data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);

  return (
    <AccountsManager
      initialAccounts={accounts}
      activeAccountId={activeAccount?.id ?? null}
    />
  );
}
