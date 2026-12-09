export function PageLoading({
  label = "Loading your workspace",
}: {
  label?: string;
}) {
  return (
    <main
      className="min-h-[80vh] bg-background px-4 py-6 sm:px-6"
      aria-busy="true"
      aria-label={label}
    >
      <div className="mx-auto max-w-7xl space-y-7">
        <div
          role="status"
          className="flex items-center gap-3 border-b border-border pb-5"
        >
          <span
            className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10"
            aria-hidden="true"
          >
            <span className="absolute size-7 rounded-full border-2 border-primary/15 border-t-primary motion-safe:animate-spin" />
            <span className="size-1.5 rounded-full bg-primary" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">CoovantaOS</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        </div>
        <div aria-hidden="true" className="space-y-7 motion-safe:animate-pulse">
          <div className="space-y-3">
            <div className="h-7 w-52 rounded-lg bg-muted" />
            <div className="h-4 w-72 max-w-full rounded bg-muted" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="space-y-5 rounded-2xl border border-border bg-card p-5"
              >
                <div className="h-3 w-24 rounded bg-muted" />
                <div className="h-8 w-32 rounded-lg bg-muted" />
                <div className="h-3 w-20 rounded bg-muted" />
              </div>
            ))}
          </div>
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="border-b border-border p-5">
              <div className="h-5 w-36 rounded bg-muted" />
            </div>
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-5 border-b border-border/60 p-5 last:border-0"
              >
                <div className="flex flex-1 items-center gap-3">
                  <div className="size-9 rounded-full bg-muted" />
                  <div className="h-3 w-2/5 rounded bg-muted" />
                </div>
                <div className="h-3 w-16 rounded bg-muted" />
                <div className="hidden h-6 w-20 rounded-full bg-muted sm:block" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

export function AppLoading() {
  return (
    <div
      className="flex min-h-[65vh] items-center justify-center bg-background p-6"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="text-center">
        <div
          className="relative mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl bg-primary/10"
          aria-hidden="true"
        >
          <span className="absolute size-11 rounded-full border-2 border-primary/15 border-t-primary motion-safe:animate-spin" />
          <span className="text-lg font-bold text-primary">T</span>
        </div>
        <p className="text-sm font-semibold text-foreground">CoovantaOS</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Preparing your page
        </p>
      </div>
    </div>
  );
}
