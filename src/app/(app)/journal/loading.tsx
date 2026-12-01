export default function JournalLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-8 w-48 rounded-lg bg-zinc-800/80" />
        <div className="h-9 w-28 rounded-lg bg-zinc-800/80" />
      </div>
      <div className="h-20 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="h-72 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
        <div className="space-y-3">
          <div className="h-12 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
          <div className="h-44 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
        </div>
      </div>
    </div>
  );
}
