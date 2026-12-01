import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_TIMEZONE,
  ensureUserSettings,
} from "@/lib/supabase/ensure-user-settings";
import { resolveTimezone } from "@/lib/trading/calculations";
import { JournalClient } from "@/components/journal/journal-client";

export default async function JournalPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const [entriesRes, settings] = await Promise.all([
    supabase
      .from("journal_entries")
      .select("*")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false }),
    ensureUserSettings(supabase, user.id),
  ]);

  const timezone = resolveTimezone(settings?.timezone ?? DEFAULT_TIMEZONE);

  return (
    <JournalClient
      userId={user.id}
      timezone={timezone}
      initialEntries={entriesRes.data ?? []}
      initialError={entriesRes.error?.message ?? null}
    />
  );
}
