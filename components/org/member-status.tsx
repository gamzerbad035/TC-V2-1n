const tones: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-800",
  pending: "bg-amber-50 text-amber-800",
  suspended: "bg-rose-50 text-rose-800",
  rejected: "bg-rose-50 text-rose-800",
};
export function MemberStatus({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${tones[status] || "bg-slate-100 text-slate-700"}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {status.replaceAll("_", " ")}
    </span>
  );
}
