"use client";

import { useId, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { usePersistedBoolean } from "@/lib/ui/use-persisted-state";

type CollapsibleSectionProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  /** Compact status/summary chips displayed in the header even when collapsed */
  summary?: ReactNode;
  /** Optional interactive controls placed on the right side of the header */
  headerActions?: ReactNode;
  defaultOpen?: boolean;
  /** LocalStorage key to remember expanded/collapsed preference across reloads */
  storageKey?: string;
  /** Controlled expanded state (overrides internal/persisted state when provided) */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
  children: ReactNode;
};

export function CollapsibleSection({
  title,
  subtitle,
  icon,
  summary,
  headerActions,
  defaultOpen = true,
  storageKey,
  open: controlledOpen,
  onOpenChange,
  className = "",
  headerClassName = "",
  contentClassName = "border-t border-zinc-800/70 p-5",
  children,
}: CollapsibleSectionProps) {
  const panelId = useId();
  const [internalOpen, setInternalOpen] = usePersistedBoolean(
    storageKey,
    defaultOpen
  );

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  function toggle() {
    const next = !isOpen;
    if (onOpenChange) {
      onOpenChange(next);
    }
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
  }

  return (
    <section
      className={`rounded-xl border border-zinc-800/90 bg-zinc-900/50 ${className}`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5 ${headerClassName}`}
      >
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="group flex min-w-0 flex-1 items-start gap-2.5 text-left focus:outline-none"
        >
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-400 transition group-hover:border-zinc-700 group-hover:text-zinc-200">
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                isOpen ? "rotate-0" : "-rotate-90"
              }`}
            />
          </span>

          {icon && <span className="mt-0.5 shrink-0">{icon}</span>}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-100 group-hover:text-white">
                {title}
              </h2>
              {summary && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {summary}
                </div>
              )}
            </div>
            {subtitle && (
              <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>
            )}
          </div>
        </button>

        {headerActions && (
          <div className="flex flex-wrap items-center gap-2">
            {headerActions}
          </div>
        )}
      </div>

      {isOpen && (
        <div id={panelId} className={contentClassName}>
          {children}
        </div>
      )}
    </section>
  );
}
