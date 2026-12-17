"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Brain,
  Calculator,
  CalendarCheck2,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import type { AccountRow } from "@/types/database";
import { setActiveAccountCookie } from "@/app/(app)/actions";
import { usePersistedBoolean } from "@/lib/ui/use-persisted-state";
import { ScrollToTopButton } from "@/components/ui/scroll-to-top";
import { CommandPalette } from "./command-palette";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/trades", label: "Trades", icon: ListOrdered },
  { href: "/calculator", label: "Size Calculator", icon: Calculator },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/psychology", label: "Psychology & Rules", icon: Brain },
  { href: "/reviews", label: "Daily & Weekly", icon: CalendarCheck2 },
  { href: "/journal", label: "Journal", icon: BookOpen },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/settings", label: "Settings", icon: Settings },
];

type AppShellProps = {
  userEmail: string;
  accounts: AccountRow[];
  activeAccountId: string | null;
  children: React.ReactNode;
};

export function AppShell({
  userEmail,
  accounts,
  activeAccountId,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = usePersistedBoolean(
    "tradelog:sidebar-collapsed",
    false
  );
  const [isSwitching, startTransition] = useTransition();

  const activeAccount =
    accounts.find((acc) => acc.id === activeAccountId) ?? accounts[0] ?? null;

  function isActivePath(href: string): boolean {
    if (href === "/") {
      return pathname === "/";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const handleAccountChange = useCallback(
    (nextId: string) => {
      startTransition(async () => {
        await setActiveAccountCookie(nextId);
        router.refresh();
      });
    },
    [router]
  );

  // Global Ctrl+K / Cmd+K quick-jump shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const accountBadge = activeAccount ? (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
        activeAccount.type === "live"
          ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
          : "bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30"
      }`}
    >
      {activeAccount.type}
    </span>
  ) : null;

  function renderSidebarContent(compact: boolean) {
    return (
      <div className="flex h-full flex-col">
        <div
          className={`flex items-center border-b border-zinc-800/80 py-4 ${
            compact ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            title="TradeLog Dashboard"
            className="flex items-center gap-2.5"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <TrendingUp className="h-4 w-4" />
            </div>
            {!compact && (
              <div>
                <span className="block text-sm font-semibold tracking-tight text-zinc-100">
                  TradeLog
                </span>
                <span className="block text-[11px] text-zinc-500">
                  4H Bias · 15M Execution
                </span>
              </div>
            )}
          </Link>

          {!compact && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="border-b border-zinc-800/80 p-3 space-y-2.5">
          <Link
            href="/trades/new"
            onClick={() => setMobileMenuOpen(false)}
            title="Log Trade"
            className={`flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 font-semibold text-zinc-950 transition hover:bg-emerald-400 ${
              compact ? "px-2 py-2.5" : "px-3 py-2 text-sm"
            }`}
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!compact && <span>Log Trade</span>}
          </Link>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setPaletteOpen(true);
            }}
            title="Quick Jump & Switch Account (Ctrl+K)"
            className={`flex w-full items-center rounded-lg border border-zinc-800 bg-zinc-950/90 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200 ${
              compact ? "justify-center p-2" : "justify-between px-2.5 py-1.5"
            }`}
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0" />
              {!compact && <span>Quick Jump...</span>}
            </span>
            {!compact && (
              <kbd className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                ⌘K
              </kbd>
            )}
          </button>

          {!compact && (
            <div className="pt-0.5">
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <span>Active Account</span>
                {accountBadge}
              </div>
              {accounts.length > 0 ? (
                <select
                  aria-label="Active trading account"
                  value={activeAccount?.id ?? ""}
                  disabled={isSwitching}
                  onChange={(e) => handleAccountChange(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs font-medium text-zinc-200 focus:border-emerald-500/60 focus:outline-none disabled:opacity-60"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      [{acc.type.toUpperCase()}] {acc.name}
                      {acc.is_archived ? " (Archived)" : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <Link
                  href="/accounts"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block rounded-lg border border-dashed border-zinc-700 bg-zinc-950/60 px-2.5 py-2 text-center text-xs text-zinc-400 transition hover:border-emerald-500/50 hover:text-emerald-300"
                >
                  + Create Demo / Live Account
                </Link>
              )}
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={compact ? item.label : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center rounded-lg py-2 text-sm font-medium transition ${
                  compact ? "justify-center px-2" : "gap-2.5 px-3"
                } ${
                  active
                    ? "bg-zinc-800/90 text-zinc-100 ring-1 ring-zinc-700/70"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-emerald-400" : "text-zinc-500"
                  }`}
                />
                {!compact && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-zinc-800/80 p-3 space-y-1.5">
          {/* Desktop sidebar collapse toggle */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            title={compact ? "Expand sidebar" : "Collapse sidebar"}
            className={`hidden lg:flex w-full items-center rounded-lg py-1.5 text-xs font-medium text-zinc-500 transition hover:bg-zinc-900 hover:text-zinc-200 ${
              compact ? "justify-center px-2" : "gap-2 px-3"
            }`}
          >
            {compact ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4" />
                <span>Collapse Sidebar</span>
              </>
            )}
          </button>

          {!compact && (
            <div className="truncate px-1 pt-1 text-xs text-zinc-400">
              {userEmail}
            </div>
          )}

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              title="Sign Out"
              className={`flex w-full items-center rounded-lg py-2 text-sm font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-rose-300 ${
                compact ? "justify-center px-2" : "gap-2 px-3"
              }`}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!compact && <span>Sign Out</span>}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 lg:flex">
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:flex-col lg:border-r lg:border-zinc-800/80 lg:bg-zinc-900/50 lg:transition-[width] lg:duration-200 ${
          sidebarCollapsed ? "lg:w-[72px]" : "lg:w-64"
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile top header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950/90 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation"
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/" className="text-sm font-semibold text-zinc-100">
            TradeLog
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Quick search"
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-200"
          >
            <Search className="h-4 w-4" />
          </button>

          {accounts.length > 0 ? (
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300"
            >
              {accountBadge}
              <span className="max-w-[100px] truncate">
                {activeAccount?.name}
              </span>
            </button>
          ) : (
            <Link
              href="/accounts"
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-400"
            >
              No Account
            </Link>
          )}
        </div>
      </header>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />
          <div className="relative z-10 w-72 max-w-[85vw] border-r border-zinc-800 bg-zinc-900 shadow-2xl">
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Main content */}
      <main
        className={`flex-1 pb-24 lg:pb-10 lg:transition-[padding] lg:duration-200 ${
          sidebarCollapsed ? "lg:pl-[72px]" : "lg:pl-64"
        }`}
      >
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Mobile bottom quick navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-zinc-800/80 bg-zinc-950/95 px-1 py-1.5 backdrop-blur lg:hidden"
      >
        <Link
          href="/"
          className={`flex flex-col items-center gap-0.5 rounded-md py-1 text-[11px] ${
            isActivePath("/") ? "text-emerald-400" : "text-zinc-400"
          }`}
        >
          <LayoutDashboard className="h-4 w-4" />
          <span>Home</span>
        </Link>
        <Link
          href="/trades"
          className={`flex flex-col items-center gap-0.5 rounded-md py-1 text-[11px] ${
            isActivePath("/trades") && !isActivePath("/trades/new")
              ? "text-emerald-400"
              : "text-zinc-400"
          }`}
        >
          <ListOrdered className="h-4 w-4" />
          <span>Trades</span>
        </Link>
        <Link
          href="/trades/new"
          className="flex flex-col items-center gap-0.5 rounded-md py-1 text-[11px] font-medium text-emerald-400"
        >
          <Plus className="h-4 w-4" />
          <span>Log</span>
        </Link>
        <Link
          href="/analytics"
          className={`flex flex-col items-center gap-0.5 rounded-md py-1 text-[11px] ${
            isActivePath("/analytics") ? "text-emerald-400" : "text-zinc-400"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Edge</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-md py-1 text-[11px] text-zinc-400"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>

      <ScrollToTopButton />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        accounts={accounts}
        activeAccountId={activeAccount?.id ?? null}
        onSwitchAccount={handleAccountChange}
      />
    </div>
  );
}
