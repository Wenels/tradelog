export default function AppLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-8 w-52 rounded-lg bg-zinc-800/80" />
        <div className="h-9 w-32 rounded-lg bg-zinc-800/80" />
      </div>
      <div className="h-16 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 rounded-xl border border-zinc-800/80 bg-zinc-900/50"
          />
        ))}
      </div>
      <div className="h-80 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
      <div className="h-96 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
    </div>
  );
}
