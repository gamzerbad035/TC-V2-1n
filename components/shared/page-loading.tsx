/** All variants render on the server and finish when their real content is ready. */
function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="relative grid size-11 shrink-0 place-items-center rounded-full bg-white shadow-[0_5px_25px_#0055e716]"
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

/** Only cold loads and explicit page-level fetches need a fallback. */
export function AppLoading({ label = "Opening page" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={`CoovantaOS · ${label}`}
      className="mx-auto flex w-fit items-center gap-3 px-5 py-14"
    >
      <BrandMark />
      <div aria-hidden="true" className="space-y-2">
        <div className="font-heading text-lg font-bold leading-none tracking-tight text-[#092963]">
          Coovanta<span className="text-primary">OS</span>
        </div>
        <div className="h-0.5 overflow-hidden rounded-full bg-primary/10">
          <div className="navigation-progress h-full w-1/3" />
        </div>
      </div>
    </div>
  );
}
export function PageLoading({
  label = "Opening workspace",
}: {
  label?: string;
}) {
  return <AppLoading label={label} />;
}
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
