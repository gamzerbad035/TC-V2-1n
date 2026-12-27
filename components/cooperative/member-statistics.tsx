import { Users, UserCheck, Clock3, UserX } from "lucide-react";

export function MemberStatistics({
  counts,
  total,
  selected,
  onSelect,
  limit,
}: {
  counts: Map<string, number>;
  total: number;
  selected: string;
  onSelect: (s: string) => void;
  limit: number | null | undefined;
}) {
  const tiles = [
    {
      key: "all",
      title: "All members",
      icon: Users,
      color: "bg-blue-50 text-blue-700",
    },
    {
      key: "active",
      title: "Active",
      icon: UserCheck,
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      key: "pending",
      title: "Pending review",
      icon: Clock3,
      color: "bg-amber-50 text-amber-800",
    },
    {
      key: "suspended",
      title: "Suspended",
      icon: UserX,
      color: "bg-rose-50 text-rose-700",
    },
  ];
  return (
    <div>
      <div
        role="group"
        aria-label="Filter members by status"
        className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4"
      >
        {tiles.map(({ key, title, icon: Icon, color }) => {
          const active = selected === key;
          return (
            <button
              type="button"
              key={key}
              aria-pressed={active}
              onClick={() => onSelect(key)}
              className={`flex min-w-0 flex-row items-center justify-between gap-1 sm:flex-col sm:items-start sm:gap-2 rounded-2xl border p-3 sm:p-4 text-left transition-colors hover:border-blue-400 focus-visible:outline-blue-600 xl:p-5 ${active ? "bg-[#062363] text-white border-[#062363]" : "bg-white text-slate-700 border-slate-200"}`}
            >
              <span className="flex w-full items-center justify-between gap-1 text-xs font-medium sm:text-sm">
                {title}
                <span
                  className={`hidden sm:inline-flex rounded-full p-1.5 ${active ? "bg-white/15" : color}`}
                >
                  <Icon size={16} />
                </span>
              </span>
              <span className="text-lg sm:text-2xl font-semibold tabular-nums">
                {(key === "all"
                  ? total
                  : (counts.get(key) ?? 0)
                ).toLocaleString("en-NG")}
              </span>
            </button>
          );
        })}
      </div>
      {limit !== undefined && (
        <div className="mt-3 flex items-center gap-3 text-xs text-slate-600">
          {limit === null ? (
            "Unlimited members on this plan"
          ) : (
            <>
              <div className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full ${total >= limit * 0.8 ? "bg-amber-500" : "bg-blue-600"}`}
                  style={{ width: Math.min(100, (100 * total) / limit) + "%" }}
                />
              </div>
              <span>
                {total} of {limit} member places used
                {total >= limit
                  ? " · Limit reached"
                  : total >= limit * 0.8
                    ? " · Near plan limit"
                    : ""}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
