/** All variants render on the server and finish when their real content is ready. */
function BrandMark({ large = false }: { large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center rounded-full bg-white shadow-[0_5px_25px_#0055e716] ${large ? "size-24" : "size-11"}`}
    >
      <span className="brand-orbit absolute inset-0 rounded-full motion-safe:animate-spin" />
      <img
        src="/coovantaos-mark.png"
        width="64"
        height="64"
        alt=""
        fetchPriority="high"
        className="size-2/3"
      />
    </span>
  );
}

function Wordmark() {
  return (
    <span
      aria-hidden="true"
      className="font-heading font-bold leading-none tracking-tight text-foreground"
    >
      Coovanta<span className="text-primary">OS</span>
    </span>
  );
}

export function AppLoading({ label = "Opening page" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={`CoovantaOS · ${label}`}
      aria-busy="true"
      className="brand-splash grid min-h-dvh place-items-center bg-background p-6"
    >
      <div className="flex flex-col items-center gap-6 text-[1.625rem]">
        <BrandMark large />
        <Wordmark />
        <div
          aria-hidden="true"
          className="h-1 w-36 overflow-hidden rounded-full bg-primary/10"
        >
          <div className="navigation-progress h-full w-1/3 rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** For data that arrives inside an existing page or card. */
export function SectionLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="flex items-center justify-center py-10"
    >
      <BrandMark />
    </div>
  );
}

export function PageLoading({
  label = "Opening workspace",
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={`CoovantaOS · ${label}`}
      className="min-h-dvh bg-background"
    >
      <div aria-hidden="true" className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4 text-xl sm:px-8">
          <BrandMark />
          <Wordmark />
          <span className="ml-auto size-9 rounded-full bg-muted" />
        </div>
        <div className="h-0.5 overflow-hidden">
          <div className="navigation-progress h-full w-1/3" />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-8"
      >
        <div className="space-y-3">
          <div className="h-7 w-44 rounded-lg bg-foreground/10" />
          <div className="h-3 w-72 max-w-full rounded-full bg-foreground/5" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="brand-placeholder space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6"
            >
              <div className="size-9 rounded-xl bg-primary/10" />
              <div className="h-3 w-2/3 rounded-full bg-foreground/5" />
              <div className="h-6 w-5/6 rounded-md bg-foreground/10" />
            </div>
          ))}
        </div>
        <div className="brand-placeholder divide-y divide-border/60 rounded-2xl border border-border bg-card">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-4 p-5">
              <div className="size-9 shrink-0 rounded-full bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-2/5 rounded-full bg-foreground/10" />
                <div className="h-2 w-1/4 rounded-full bg-foreground/5" />
              </div>
              <div className="h-5 w-16 rounded-full bg-primary/5" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
