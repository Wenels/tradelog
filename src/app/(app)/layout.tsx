import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ensureUserSettings } from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import { AppShell } from "@/components/layout/app-shell";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [, accountsResult] = await Promise.all([
    ensureUserSettings(supabase, user.id),
    supabase
      .from("accounts")
      .select("*")
      .order("created_at", { ascending: true }),
  ]);

  const accounts = accountsResult.data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);

  return (
    <AppShell
      userEmail={user.email ?? ""}
      accounts={accounts}
      activeAccountId={activeAccount?.id ?? null}
    >
      {children}
    </AppShell>
  );
}
