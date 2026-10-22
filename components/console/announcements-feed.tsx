import { Megaphone, TriangleAlert } from "lucide-react";
export interface AnnouncementNotice {
  id: string;
  title: string;
  message: string;
  category: string;
  created_at: string;
  expires_at: string | null;
}
export function AnnouncementsFeed({
  announcements,
  maintenanceNotice,
}: {
  announcements: AnnouncementNotice[];
  maintenanceNotice?: string;
}) {
  if (!announcements.length && !maintenanceNotice) return null;
  return (
    <section aria-label="Announcements" className="mb-6 space-y-3">
      {maintenanceNotice && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950"
        >
          <p className="mb-1 flex items-center gap-2 font-semibold">
            <TriangleAlert className="h-4 w-4" />
            Service notice
          </p>
          <p className="whitespace-pre-wrap break-words leading-6">
            {maintenanceNotice}
          </p>
        </div>
      )}
      {announcements.map((a) => (
        <article
          key={a.id}
          className={`rounded-xl border p-5 ${a.category === "alert" ? "border-amber-200 bg-amber-50" : "border-indigo-100 bg-indigo-50/60"}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Megaphone className="h-4 w-4 shrink-0 text-indigo-600" />
              {a.title}
            </h2>
            <time dateTime={a.created_at} className="text-xs text-slate-500">
              {new Intl.DateTimeFormat("en-GB", {
                dateStyle: "medium",
                timeZone: "Africa/Lagos",
              }).format(new Date(a.created_at))}
            </time>
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
            {a.message}
          </p>
        </article>
      ))}
    </section>
  );
}
