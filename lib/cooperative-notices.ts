import { consoleSettings, visibleAnnouncements } from "@/lib/console/server";
/** A failed notice lookup must never look like an empty notice feed. */
export async function loadCooperativeNotices() {
  const results = await Promise.allSettled([
    visibleAnnouncements("platform"),
    consoleSettings(),
  ]);
  const failed = results.some((r) => r.status === "rejected");
  results.forEach((result, index) => {
    if (result.status === "rejected")
      console.error("Cooperative notice lookup failed", {
        section: index === 0 ? "announcements" : "settings",
        code:
          typeof result.reason === "object" && result.reason
            ? result.reason.code
            : undefined,
      });
  });
  return {
    announcements: results[0].status === "fulfilled" ? results[0].value : [],
    maintenanceNotice:
      results[1].status === "fulfilled"
        ? results[1].value.maintenance_notice
        : "",
    failed,
  };
}
