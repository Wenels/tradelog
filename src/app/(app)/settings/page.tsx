import { createClient } from "@/lib/supabase/server";
import { ensureUserSettings } from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import { SettingsForm } from "@/components/settings/settings-form";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const [settings, accountsRes, screenshotsRes] = await Promise.all([
    ensureUserSettings(supabase, user.id),
    supabase
      .from("accounts")
      .select("*")
      .order("created_at", { ascending: true }),
    supabase.from("trade_screenshots").select("file_size_bytes"),
  ]);

  const accounts = accountsRes.data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);
  const screenshotRows = screenshotsRes.data ?? [];
  const totalStorageBytes = screenshotRows.reduce(
    (sum, r) => sum + (r.file_size_bytes ?? 0),
    0
  );

  return (
    <SettingsForm
      userId={user.id}
      initialSettings={settings}
      accounts={accounts}
      activeAccountId={activeAccount?.id ?? null}
      totalStorageBytes={totalStorageBytes}
      screenshotCount={screenshotRows.length}
    />
  );
}
