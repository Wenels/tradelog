import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_PIP_SIZES,
  ensureUserSettings,
  resolveChecklistItems,
} from "@/lib/supabase/ensure-user-settings";
import { TradeDetailView } from "@/components/trades/trade-detail-view";

type TradeDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function TradeDetailPage({ params }: TradeDetailPageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [tradeRes, settings] = await Promise.all([
    supabase
      .from("trades")
      .select("*")
      .eq("id", id)
      .maybeSingle(),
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

  const trade = tradeRes.data;

  const { data: account } = await supabase
    .from("accounts")
    .select("*")
    .eq("id", trade.account_id)
    .maybeSingle();

  return (
    <TradeDetailView
      trade={trade}
      account={account ?? null}
      pipSizeMap={settings?.pip_size_per_symbol ?? DEFAULT_PIP_SIZES}
      availableChecklistItems={resolveChecklistItems(
        settings?.custom_checklist_items
      )}
      userId={user?.id ?? ""}
    />
  );
}
