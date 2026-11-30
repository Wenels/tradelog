import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_PIP_SIZES,
  ensureUserSettings,
} from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";
import { getAccountsWithBalances } from "@/lib/accounts/account-balances";
import { PositionSizeCalculator } from "@/components/calculator/position-size-calculator";

export default async function CalculatorPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ accounts, error }, settings] = await Promise.all([
    getAccountsWithBalances(supabase),
    user ? ensureUserSettings(supabase, user.id) : Promise.resolve(null),
  ]);

  const activeAccount = await resolveActiveAccount(accounts);
  const activeWithBalance =
    accounts.find((a) => a.id === activeAccount?.id) ?? accounts[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Position Size Calculator
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {activeWithBalance
              ? `Pre-filled from ${activeWithBalance.name} (${activeWithBalance.type.toUpperCase()}): $${activeWithBalance.current_balance.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} balance.`
              : "Size every position by fixed risk % and structural stop loss distance."}
          </p>
        </div>

        <Link
          href="/settings"
          className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
        >
          Edit Pip Sizes &amp; Guardrails
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          Could not load account balances: {error}
        </div>
      )}

      <PositionSizeCalculator
        initialBalance={activeWithBalance?.current_balance ?? 1000}
        pipSizeMap={settings?.pip_size_per_symbol ?? DEFAULT_PIP_SIZES}
        maxRiskPerTradeUsd={
          settings ? Number(settings.max_risk_per_trade_usd) : 50
        }
      />

      <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 text-xs leading-relaxed text-zinc-400">
        <p className="font-medium text-zinc-300">How lot sizing works here</p>
        <ul className="mt-2 space-y-1">
          <li>
            • Formula:{" "}
            <code className="text-zinc-200">
              lot = dollar_risk / (SL_pips × pip_size × contract_size)
            </code>
          </li>
          <li>
            • For <code className="text-zinc-200">XAUUSD</code>, contract size
            is 100 oz/lot and pip size is{" "}
            <code className="text-zinc-200">
              {settings?.pip_size_per_symbol?.XAUUSD ?? 0.1}
            </code>{" "}
            ($10/pip per 1.00 lot).
          </li>
          <li>
            • Lot sizes always round <strong>down</strong> to the nearest{" "}
            <code className="text-zinc-200">0.01</code> step so actual risk
            never exceeds your chosen target %.
          </li>
        </ul>
      </div>
    </div>
  );
}
