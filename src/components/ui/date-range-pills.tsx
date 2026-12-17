"use client";

import type { DateRangePreset } from "@/lib/trading/calculations";

const PRESET_OPTIONS: Array<{ value: DateRangePreset; label: string }> = [
  { value: "this_week", label: "This Week" },
  { value: "this_month", label: "This Month" },
  { value: "last_30_days", label: "30D" },
  { value: "all_time", label: "All Time" },
  { value: "custom", label: "Custom" },
];

type DateRangePillsProps = {
  preset: DateRangePreset;
  onPresetChange: (next: DateRangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (next: string) => void;
  onCustomEndChange: (next: string) => void;
  timezone: string;
  idPrefix: string;
};

export function DateRangePills({
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  timezone,
  idPrefix,
}: DateRangePillsProps) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Date Range
        </span>
        <div
          role="group"
          aria-label="Date range presets"
          className="mt-1 inline-flex flex-wrap gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-1"
        >
          {PRESET_OPTIONS.map((opt) => {
            const active = preset === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onPresetChange(opt.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {preset === "custom" && (
        <>
          <div>
            <label
              htmlFor={`${idPrefix}-start-date`}
              className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500"
            >
              From ({timezone})
            </label>
            <input
              id={`${idPrefix}-start-date`}
              type="date"
              value={customStart}
              onChange={(e) => onCustomStartChange(e.target.value)}
              className="mt-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-end-date`}
              className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500"
            >
              To ({timezone})
            </label>
            <input
              id={`${idPrefix}-end-date`}
              type="date"
              value={customEnd}
              onChange={(e) => onCustomEndChange(e.target.value)}
              className="mt-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
        </>
      )}
    </div>
  );
}
