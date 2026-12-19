// Bucket dates at midnight in Lagos (UTC+1), regardless of browser timezone.
const lagosOffset = 3_600_000;
function windows(now: number, monthly: boolean) {
  const today = new Date(now + lagosOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setUTCHours(0, 0, 0, 0);
    if (monthly) {
      d.setUTCDate(1);
      d.setUTCMonth(today.getUTCMonth() + i - 6);
    } else d.setUTCDate(today.getUTCDate() + i - 6);
    const label = d.toLocaleDateString("en-GB", {
      timeZone: "UTC",
      ...(monthly ? { month: "short" } : { weekday: "short" }),
    });
    const full = d.toLocaleDateString("en-GB", {
      timeZone: "UTC",
      month: "short",
      year: "numeric",
      ...(!monthly ? { day: "numeric" } : {}),
    });
    return { start: d.getTime() - lagosOffset, label, full, count: 0 };
  });
}
export function registrationSeries(now: number) {
  return { days: windows(now, false), months: windows(now, true) };
}
export type RegistrationSeries = ReturnType<typeof registrationSeries>;
export function addRegistrations(
  series: RegistrationSeries,
  rows: { created_at?: string | null }[],
  now: number,
) {
  for (const row of rows) {
    const time = Date.parse(row.created_at || "");
    if (!Number.isFinite(time) || time > now) continue;
    for (const period of [series.days, series.months]) {
      for (let i = period.length - 1; i >= 0; i--) {
        if (time >= period[i].start) {
          period[i].count++;
          break;
        }
      }
    }
  }
  return series;
}
