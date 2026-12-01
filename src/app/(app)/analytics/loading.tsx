export default function AnalyticsLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-8 w-56 rounded-lg bg-zinc-800/80" />
        <div className="h-9 w-28 rounded-lg bg-zinc-800/80" />
      </div>
      <div className="h-16 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
      <div className="h-72 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-72 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
        <div className="h-72 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
      </div>
      <div className="h-80 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
    </div>
  );
}
