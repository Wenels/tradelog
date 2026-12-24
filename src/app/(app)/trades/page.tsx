import { createClient } from "@/lib/supabase/server";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import {
  ensureUserSettings,
  resolveEntryTypes,
} from "@/lib/supabase/ensure-user-settings";
import { TradesTable } from "@/components/trades/trades-table";
import { BUCKET } from "@/lib/screenshots/storage";

export default async function TradesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [tradesRes, accountsRes, settings] = await Promise.all([
    supabase
      .from("trades")
      .select("*")
      .order("open_time", { ascending: false }),
    supabase
      .from("accounts")
      .select("*")
      .order("created_at", { ascending: true }),
    user ? ensureUserSettings(supabase, user.id) : Promise.resolve(null),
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
  const trades = tradesRes.data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);

  // Fetch one thumbnail per trade, preferring "Entry" and falling back to the earliest screenshot
  const thumbnailMap: Record<string, string> = {};
  if (trades.length > 0) {
    const tradeIds = trades.map((t) => t.id);
    const { data: thumbRows } = await supabase
      .from("trade_screenshots")
      .select("trade_id, storage_path, label")
      .in("trade_id", tradeIds)
      .order("created_at", { ascending: true });

    if (thumbRows && thumbRows.length > 0) {
      const pickedPathByTrade = new Map<string, string>();
      const hasEntryPick = new Set<string>();
      for (const row of thumbRows) {
        if (hasEntryPick.has(row.trade_id)) continue;
        if (row.label === "Entry") {
          pickedPathByTrade.set(row.trade_id, row.storage_path);
          hasEntryPick.add(row.trade_id);
        } else if (!pickedPathByTrade.has(row.trade_id)) {
          pickedPathByTrade.set(row.trade_id, row.storage_path);
        }
      }

      const paths = Array.from(pickedPathByTrade.values());
      const pathToTradeId = new Map<string, string>();
      for (const [tradeId, path] of pickedPathByTrade.entries()) {
        pathToTradeId.set(path, tradeId);
      }

      if (paths.length > 0) {
        const { data: signed } = await supabase.storage
          .from(BUCKET)
          .createSignedUrls(paths, 3600);

        for (const s of signed ?? []) {
          if (s.signedUrl && s.path) {
            const tradeId = pathToTradeId.get(s.path);
            if (tradeId) thumbnailMap[tradeId] = s.signedUrl;
          }
        }
      }
    }
  }

  return (
    <TradesTable
      trades={trades}
      accounts={accounts}
      activeAccountId={activeAccount?.id ?? null}
      availableEntryTypes={resolveEntryTypes(settings?.custom_entry_types)}
      thumbnailMap={thumbnailMap}
    />
  );
}
