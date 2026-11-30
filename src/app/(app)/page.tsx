import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ensureUserSettings } from "@/lib/supabase/ensure-user-settings";
import { resolveActiveAccount } from "@/lib/accounts/active-account";

const PHASES = [
  { label: "Phase 1: Project setup, Supabase schema + RLS, auth, base layout", done: true },
  { label: "Phase 2: Position size calculator, add/edit trade form, trades list & detail", done: false },
  { label: "Phase 3: Screenshot upload, browser compression & private gallery", done: false },
  { label: "Phase 4: Dashboard stats, equity curve & sample trades seed", done: false },
  { label: "Phase 5: Edge analytics (setup, session, bias flip, R:R, heatmaps)", done: false },
  { label: "Phase 6: Psychology analytics, weaknesses, rules & journal", done: false },
  { label: "Phase 7: Daily/weekly review, checklist, risk guardrails & cooldown", done: false },
  { label: "Phase 8: Exness CSV import/export, settings & Vercel deploy", done: false },
];

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [accountsResult, settings] = user
    ? await Promise.all([
        supabase
          .from("accounts")
          .select("*")
          .order("created_at", { ascending: true }),
        ensureUserSettings(supabase, user.id),
      ])
    : [{ data: null, error: null }, null];

  const accounts = accountsResult.data ?? [];
  const activeAccount = await resolveActiveAccount(accounts);
  const pipSizes = settings?.pip_size_per_symbol ?? {
    XAUUSD: 0.1,
    EURUSD: 0.0001,
    GBPAUD: 0.0001,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Phase 1 foundation is active. Verify your auth session, RLS, and
            Demo/Live accounts before moving to Phase 2.
          </p>
        </div>

        <Link
          href="/accounts"
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          <Wallet className="h-4 w-4" />
          Manage Accounts
        </Link>
      </div>

      {accountsResult.error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          Could not load accounts: {accountsResult.error.message}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">
              Active Account
            </h2>
            {activeAccount && (
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  activeAccount.type === "live"
                    ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                    : "bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30"
                }`}
              >
                {activeAccount.type}
              </span>
            )}
          </div>

          {activeAccount ? (
            <div className="mt-4 space-y-2 text-sm">
              <p className="text-lg font-semibold text-zinc-100">
                {activeAccount.name}
              </p>
              <p className="text-zinc-400">
                Broker: <span className="text-zinc-200">{activeAccount.broker}</span>
              </p>
              <p className="text-zinc-400">
                Starting Balance:{" "}
                <span className="font-mono text-zinc-200">
                  {Number(activeAccount.starting_balance).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                  {activeAccount.currency}
                </span>
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-zinc-400">
                No trading account created yet. Create your first Exness Demo
                account to test RLS writes.
              </p>
              <Link
                href="/accounts"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-400 hover:text-emerald-300"
              >
                Create Demo Account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Settings &amp; Pip Definitions
            </h2>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <dt className="text-xs text-zinc-500">Max Risk / Trade</dt>
              <dd className="mt-1 font-mono font-semibold text-zinc-100">
                ${Number(settings?.max_risk_per_trade_usd ?? 50).toFixed(2)}
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <dt className="text-xs text-zinc-500">Max Daily Loss</dt>
              <dd className="mt-1 font-mono font-semibold text-zinc-100">
                ${Number(settings?.max_daily_loss_usd ?? 100).toFixed(2)}
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <dt className="text-xs text-zinc-500">Max Trades / Day</dt>
              <dd className="mt-1 font-mono font-semibold text-zinc-100">
                {settings?.max_trades_per_day ?? 3}
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <dt className="text-xs text-zinc-500">Pip Sizes</dt>
              <dd className="mt-1 font-mono text-xs text-zinc-200">
                {Object.entries(pipSizes)
                  .map(([sym, size]) => `${sym}: ${size}`)
                  .join(" · ")}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-5">
        <h2 className="text-sm font-semibold text-zinc-100">Build Progress</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {PHASES.map((phase) => (
            <li
              key={phase.label}
              className={`flex items-center gap-2.5 ${
                phase.done ? "text-emerald-300" : "text-zinc-500"
              }`}
            >
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  phase.done ? "text-emerald-400" : "text-zinc-700"
                }`}
              />
              <span>{phase.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
