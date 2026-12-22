import Link from "@/components/shared/navigation-link";

const places = [
  ["member-savings", "Goals & schedules"],
  ["savings-programs", "Programmes"],
  ["enrollments", "Enrolments"],
  ["withdrawal-requests", "Personal withdrawals"],
  ["savings-requests", "Programme withdrawals"],
] as const;
export function SavingsNavigation({
  current,
}: {
  current: (typeof places)[number][0];
}) {
  return (
    <nav
      aria-label="Member savings"
      className="mb-6 flex flex-wrap gap-x-1 gap-y-1 border-b border-slate-200 pb-3"
    >
      {places.map(([path, name]) => (
        <Link
          key={path}
          href={"/auth/cooperative/" + path}
          aria-current={path === current ? "page" : undefined}
          className={
            "rounded-lg px-3 py-2 text-[13px] font-medium " +
            (path === current
              ? "bg-blue-700 text-white"
              : "text-slate-600 hover:bg-blue-50 hover:text-blue-800")
          }
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
