export default function ReviewsLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-8 w-64 rounded-lg bg-zinc-800/80" />
        <div className="h-9 w-36 rounded-lg bg-zinc-800/80" />
      </div>
      <div className="h-10 w-80 rounded-lg bg-zinc-800/80" />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="h-96 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
        <div className="h-96 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
      </div>
    </div>
  );
}
