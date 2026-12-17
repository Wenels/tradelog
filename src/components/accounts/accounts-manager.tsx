"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Check,
  Loader2,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import type { AccountRow, AccountType } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import { setActiveAccountCookie } from "@/app/(app)/actions";
import { CollapsibleSection } from "@/components/ui/collapsible-section";

type AccountsManagerProps = {
  initialAccounts: AccountRow[];
  activeAccountId: string | null;
};

export function AccountsManager({
  initialAccounts,
  activeAccountId,
}: AccountsManagerProps) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<AccountRow[]>(initialAccounts);
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("demo");
  const [broker, setBroker] = useState("Exness");
  const [startingBalance, setStartingBalance] = useState("1000");
  const [currency, setCurrency] = useState("USD");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const trimmedName = name.trim();
    const balanceNum = Number(startingBalance);
    if (!trimmedName) {
      setErrorMessage("Account name is required.");
      return;
    }
    if (!Number.isFinite(balanceNum) || balanceNum < 0) {
      setErrorMessage("Starting balance must be a valid non-negative number.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("accounts")
        .insert({
          name: trimmedName,
          type,
          broker: broker.trim() || "Exness",
          starting_balance: balanceNum,
          currency: currency.trim().toUpperCase() || "USD",
        })
        .select("*")
        .single();

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setAccounts((prev) => [...prev, data]);
      setName("");
      setStatusMessage(`Created ${data.type.toUpperCase()} account "${data.name}".`);
      await setActiveAccountCookie(data.id);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to create account."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleArchive(account: AccountRow) {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyId(account.id);

    try {
      const supabase = createClient();
      const nextArchived = !account.is_archived;
      const { data, error } = await supabase
        .from("accounts")
        .update({ is_archived: nextArchived })
        .eq("id", account.id)
        .select("*")
        .single();

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setAccounts((prev) =>
        prev.map((item) => (item.id === account.id ? data : item))
      );
      setStatusMessage(
        nextArchived
          ? `Archived "${account.name}". Its trade history remains preserved.`
          : `Restored "${account.name}".`
      );
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to update account."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(account: AccountRow) {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyId(account.id);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("accounts")
        .delete()
        .eq("id", account.id);

      if (error) {
        if (error.code === "23503") {
          setErrorMessage(
            `Cannot delete "${account.name}" because it still has logged trades. Archive the account instead to hide it without losing history, or delete its trades first.`
          );
          return;
        }
        setErrorMessage(error.message);
        return;
      }

      setAccounts((prev) => prev.filter((item) => item.id !== account.id));
      setStatusMessage(`Deleted account "${account.name}".`);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to delete account."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleSetActive(accountId: string) {
    setErrorMessage(null);
    setBusyId(accountId);
    try {
      await setActiveAccountCookie(accountId);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
          Trading Accounts
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Keep Demo and Live accounts strictly separate so demo data never mixes
          with live performance.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          {statusMessage}
        </div>
      )}

      <CollapsibleSection
        title="Add Demo or Live Account"
        subtitle="Create a separate Exness Demo or Live account"
        icon={<Plus className="h-4 w-4 text-emerald-400" />}
        storageKey={accounts.length > 0 ? "tradelog:accounts:create" : undefined}
        defaultOpen={accounts.length === 0}
      >
        <form onSubmit={handleCreate}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <label
              htmlFor="account-name"
              className="mb-1.5 block text-xs font-medium text-zinc-400"
            >
              Account Name
            </label>
            <input
              id="account-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Exness Demo #1"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="account-type"
              className="mb-1.5 block text-xs font-medium text-zinc-400"
            >
              Type
            </label>
            <select
              id="account-type"
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="demo">Demo</option>
              <option value="live">Live</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="account-balance"
              className="mb-1.5 block text-xs font-medium text-zinc-400"
            >
              Starting Balance
            </label>
            <input
              id="account-balance"
              type="number"
              step="0.01"
              min="0"
              required
              value={startingBalance}
              onChange={(e) => setStartingBalance(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="account-broker"
              className="mb-1.5 block text-xs font-medium text-zinc-400"
            >
              Broker / Currency
            </label>
            <div className="flex gap-2">
              <input
                id="account-broker"
                type="text"
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
                placeholder="Exness"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
              <input
                aria-label="Account currency"
                type="text"
                maxLength={6}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-20 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-center text-sm uppercase text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Create Account
          </button>
        </div>
        </form>
      </CollapsibleSection>

      {accounts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center">
          <Wallet className="mx-auto h-8 w-8 text-zinc-600" />
          <p className="mt-3 text-sm font-medium text-zinc-200">
            No accounts yet
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Create your Exness Demo account above to start logging trades.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {accounts.map((acc) => {
            const isActive = acc.id === activeAccountId;
            const isBusy = busyId === acc.id;

            return (
              <div
                key={acc.id}
                className={`rounded-xl border p-4 transition ${
                  isActive
                    ? "border-emerald-500/40 bg-zinc-900/80"
                    : "border-zinc-800/90 bg-zinc-900/40"
                } ${acc.is_archived ? "opacity-65" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          acc.type === "live"
                            ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                            : "bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30"
                        }`}
                      >
                        {acc.type}
                      </span>
                      {acc.is_archived && (
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium uppercase text-zinc-400">
                          Archived
                        </span>
                      )}
                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                          <Check className="h-3 w-3" />
                          Active
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-zinc-100">
                      {acc.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {acc.broker} · Starting balance:{" "}
                      <span className="font-mono text-zinc-200">
                        {Number(acc.starting_balance).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{" "}
                        {acc.currency}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-3">
                  {!isActive && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSetActive(acc.id)}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-50"
                    >
                      Set Active
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleArchive(acc)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-50"
                  >
                    {acc.is_archived ? (
                      <>
                        <ArchiveRestore className="h-3.5 w-3.5" />
                        Restore
                      </>
                    ) : (
                      <>
                        <Archive className="h-3.5 w-3.5" />
                        Archive
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(acc)}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
