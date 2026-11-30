export default function AppLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 w-48 rounded-lg bg-zinc-800/80" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-40 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
        <div className="h-40 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
      </div>
      <div className="h-56 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
    </div>
  );
}
