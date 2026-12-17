"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Brain,
  Calculator,
  CalendarCheck2,
  Check,
  LayoutDashboard,
  ListOrdered,
  Plus,
  Search,
  Settings,
  Wallet,
  X,
} from "lucide-react";
import type { AccountRow } from "@/types/database";

type CommandItem = {
  id: string;
  group: "Pages & Quick Actions" | "Switch Active Account";
  label: string;
  keywords: string;
  badge?: string;
  badgeTone?: "live" | "demo" | "action";
  active?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
};

type CommandPaletteProps = {
  open: boolean;
  onClose: () => void;
  accounts: AccountRow[];
  activeAccountId: string | null;
  onSwitchAccount: (accountId: string) => void;
};

export function CommandPalette({
  open,
  onClose,
  accounts,
  activeAccountId,
  onSwitchAccount,
}: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);

  function closeAndReset() {
    setQuery("");
    setHighlightIdx(0);
    onClose();
  }

  const allItems = useMemo<CommandItem[]>(() => {
    const go = (href: string) => {
      closeAndReset();
      router.push(href);
    };

    const pageItems: CommandItem[] = [
      {
        id: "new-trade",
        group: "Pages & Quick Actions",
        label: "Log New Trade",
        keywords: "add trade create log buy sell",
        badge: "Quick Action",
        badgeTone: "action",
        icon: Plus,
        onSelect: () => go("/trades/new"),
      },
      {
        id: "nav-dashboard",
        group: "Pages & Quick Actions",
        label: "Dashboard",
        keywords: "home overview stats equity calendar pnl",
        icon: LayoutDashboard,
        onSelect: () => go("/"),
      },
      {
        id: "nav-trades",
        group: "Pages & Quick Actions",
        label: "Trades List",
        keywords: "history table journal entries filter",
        icon: ListOrdered,
        onSelect: () => go("/trades"),
      },
      {
        id: "nav-calc",
        group: "Pages & Quick Actions",
        label: "Position Size Calculator",
        keywords: "lots risk sl pips xauusd eurusd gbpaud",
        icon: Calculator,
        onSelect: () => go("/calculator"),
      },
      {
        id: "nav-analytics",
        group: "Pages & Quick Actions",
        label: "System Edge Analytics",
        keywords: "fvg breaker session 4h bias heatmap streaks",
        icon: BarChart3,
        onSelect: () => go("/analytics"),
      },
      {
        id: "nav-psychology",
        group: "Pages & Quick Actions",
        label: "Psychology, Weaknesses & Rules",
        keywords: "emotions mistakes tilt rules weaknesses",
        icon: Brain,
        onSelect: () => go("/psychology"),
      },
      {
        id: "nav-reviews",
        group: "Pages & Quick Actions",
        label: "Daily & Weekly Reviews",
        keywords: "review weekly reflection daily calendar score",
        icon: CalendarCheck2,
        onSelect: () => go("/reviews"),
      },
      {
        id: "nav-journal",
        group: "Pages & Quick Actions",
        label: "Trading Journal",
        keywords: "notes writing prompts reflection",
        icon: BookOpen,
        onSelect: () => go("/journal"),
      },
      {
        id: "nav-accounts",
        group: "Pages & Quick Actions",
        label: "Trading Accounts",
        keywords: "demo live exness broker balance archive",
        icon: Wallet,
        onSelect: () => go("/accounts"),
      },
      {
        id: "nav-settings",
        group: "Pages & Quick Actions",
        label: "Settings, Pip Sizes & CSV Import/Export",
        keywords: "timezone pip size guardrails csv exness backup storage",
        icon: Settings,
        onSelect: () => go("/settings"),
      },
    ];

    const accountItems: CommandItem[] = accounts.map((acc) => ({
      id: `acc-${acc.id}`,
      group: "Switch Active Account",
      label: `${acc.name}${acc.is_archived ? " (Archived)" : ""}`,
      keywords: `account switch ${acc.type} ${acc.name} ${acc.broker}`,
      badge: acc.type.toUpperCase(),
      badgeTone: acc.type === "live" ? "live" : "demo",
      active: acc.id === activeAccountId,
      icon: Wallet,
      onSelect: () => {
        onSwitchAccount(acc.id);
        closeAndReset();
      },
    }));

    return [...pageItems, ...accountItems];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts, activeAccountId, router, onSwitchAccount]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  const safeIdx =
    filtered.length === 0 ? 0 : Math.min(highlightIdx, filtered.length - 1);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setQuery("");
        setHighlightIdx(0);
        onClose();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlightIdx((prev) =>
          filtered.length === 0 ? 0 : (prev + 1) % filtered.length
        );
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlightIdx((prev) =>
          filtered.length === 0
            ? 0
            : (prev - 1 + filtered.length) % filtered.length
        );
      } else if (event.key === "Enter" && filtered[safeIdx]) {
        event.preventDefault();
        filtered[safeIdx].onSelect();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, safeIdx, onClose]);

  if (!open) return null;

  const groups: Array<CommandItem["group"]> = [
    "Pages & Quick Actions",
    "Switch Active Account",
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[12vh] backdrop-blur-xs"
      onClick={closeAndReset}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick navigation and account switcher"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-zinc-800 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-zinc-500" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightIdx(0);
            }}
            placeholder="Jump to page, tool, or switch account..."
            className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={closeAndReset}
            aria-label="Close quick jump"
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-zinc-500">
              No matching pages or accounts.
            </p>
          ) : (
            groups.map((groupName) => {
              const items = filtered.filter((i) => i.group === groupName);
              if (items.length === 0) return null;
              return (
                <div key={groupName} className="mb-2 last:mb-0">
                  <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    {groupName}
                  </p>
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const flatIndex = filtered.indexOf(item);
                      const isHighlighted = flatIndex === safeIdx;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setHighlightIdx(flatIndex)}
                          onClick={item.onSelect}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${
                            isHighlighted
                              ? "bg-zinc-800/90 text-zinc-100"
                              : "text-zinc-300 hover:bg-zinc-900"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                isHighlighted
                                  ? "text-emerald-400"
                                  : "text-zinc-500"
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>

                          <span className="flex shrink-0 items-center gap-2">
                            {item.active && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                                <Check className="h-3.5 w-3.5" />
                                Active
                              </span>
                            )}
                            {item.badge && (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                  item.badgeTone === "live"
                                    ? "bg-emerald-500/15 text-emerald-400"
                                    : item.badgeTone === "demo"
                                    ? "bg-sky-500/15 text-sky-400"
                                    : "bg-emerald-500/15 text-emerald-300"
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-800/80 bg-zinc-900/40 px-4 py-2 text-[11px] text-zinc-500">
          <span>↑↓ Navigate · ↵ Select · Esc Close</span>
          <span className="hidden sm:inline">Shortcut: Ctrl/⌘ + K</span>
        </div>
      </div>
    </div>
  );
}
