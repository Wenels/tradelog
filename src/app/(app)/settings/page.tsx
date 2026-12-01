import { createClient } from "@/lib/supabase/server";
import { ensureUserSettings } from "@/lib/supabase/ensure-user-settings";
import { SettingsForm } from "@/components/settings/settings-form";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const settings = await ensureUserSettings(supabase, user.id);

  return (
    <SettingsForm userId={user.id} initialSettings={settings} />
  );
}
