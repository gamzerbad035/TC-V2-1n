import { memberCapacity, type MemberUsage } from "@/lib/member-capacity";
export function MemberCapacity({
  plan,
  usage,
}: {
  plan: string;
  usage?: MemberUsage;
}) {
  if (!usage)
    return (
      <p className="mt-4 text-sm text-amber-800">
        Member usage unavailable. Refresh to retry.
      </p>
    );
  const c = memberCapacity(plan, usage);
  return (
    <section
      aria-label="Cooperative member status and capacity"
      className="mt-4 space-y-3 rounded-xl border bg-slate-50 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Member capacity</p>
        <p className="text-sm">
          {c.total.toLocaleString()} /{" "}
          {c.limit === null
            ? "Unlimited"
            : c.limit === undefined
              ? "Unknown plan"
              : c.limit.toLocaleString()}
          {c.percentage !== null && (
            <strong className="ml-2">{c.percentage}% used</strong>
          )}
        </p>
      </div>
      {c.percentage !== null && (
        <div
          role="progressbar"
          aria-label="Member plan capacity used"
          aria-valuenow={Math.min(c.percentage, 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 overflow-hidden rounded-full bg-slate-200"
        >
          <div
            className={
              c.percentage >= 100
                ? "h-full bg-red-600"
                : c.percentage >= 80
                  ? "h-full bg-amber-500"
                  : "h-full bg-teal-600"
            }
            style={{ width: Math.min(c.percentage, 100) + "%" }}
          />
        </div>
      )}
      {c.overLimit && (
        <p className="text-xs font-medium text-red-700">
          Above the subscription limit. Review membership or upgrade the plan.
        </p>
      )}
      {c.limit === null && (
        <p className="text-xs text-slate-500">
          This plan has unlimited member capacity; no capacity percentage
          applies.
        </p>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
        {c.statuses
          .filter(
            (s) => s.count > 0 || s.label === "Active" || s.label === "Pending",
          )
          .map((s) => (
            <span key={s.label}>
              {s.label}: <strong>{s.count}</strong> ({s.percentage}%)
            </span>
          ))}
        <span>
          Administrator accounts: <strong>{Number(usage.admin_count)}</strong>
        </span>
      </div>
      <p className="text-xs text-slate-500">
        Capacity includes all registered member records. Status percentages are
        shares of the total membership.
      </p>
    </section>
  );
}
