import Link from "next/link";
import { ArrowLeft } from "lucide-react";

type PhasePlaceholderProps = {
  title: string;
  phase: string;
  description: string;
  plannedFeatures: string[];
};

export function PhasePlaceholder({
  title,
  phase,
  description,
  plannedFeatures,
}: PhasePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
            {phase}
          </span>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-100">
            {title}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">{description}</p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>
      </div>

      <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-6">
        <h2 className="text-sm font-medium text-zinc-200">
          Scheduled for {phase}
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-zinc-400">
          {plannedFeatures.map((feature) => (
            <li key={feature} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500/70" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
