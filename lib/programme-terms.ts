import { savingsDay } from "@/lib/savings-goal";
export function programmeDate(value: unknown) {
  if (!value) return "";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  return Number.isFinite(parsed.getTime()) ? savingsDay(parsed) : "";
}
export function programmeTerms(
  body: Record<string, any>,
  existing: Record<string, any> = {},
) {
  const merged = { ...existing, ...body },
    out: Record<string, any> = {};
  for (const key of [
    "enrollment_start_date",
    "enrollment_end_date",
    "maturity_date",
  ]) {
    if (!(key in body)) continue;
    const value = body[key];
    if (value === null || value === "") {
      out[key] = null;
      continue;
    }
    if (typeof value !== "string") throw Error("Choose valid programme dates.");
    const date = programmeDate(value),
      parsed = new Date(date + "T00:00:00Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date
    )
      throw Error("Choose valid programme dates.");
    out[key] =
      key === "maturity_date"
        ? date
        : `${date}T${key === "enrollment_end_date" ? "23:59:59.999" : "00:00:00"}+01:00`;
  }
  const dates = { ...merged, ...out },
    start = dates.enrollment_start_date
      ? Date.parse(dates.enrollment_start_date)
      : null,
    end = dates.enrollment_end_date
      ? Date.parse(dates.enrollment_end_date)
      : null,
    maturity = dates.maturity_date
      ? Date.parse(programmeDate(dates.maturity_date) + "T23:59:59.999+01:00")
      : null;
  if (
    (start !== null && end !== null && start > end) ||
    (maturity !== null &&
      ((start !== null && start > maturity) ||
        (end !== null && end > maturity)))
  )
    throw Error(
      "Enrolment must open before it closes, and close by the maturity date.",
    );
  const frequency = merged.contribution_frequency || "flexible";
  if (
    merged.auto_deduct_enabled &&
    !["daily", "weekly", "monthly", "flexible"].includes(frequency)
  )
    throw Error(
      "Automatic contributions support daily, weekly, monthly or flexible programmes.",
    );
  if (
    merged.minimum_contribution !== undefined ||
    merged.maximum_contribution !== undefined
  ) {
    const min = Number(merged.minimum_contribution || 0),
      max =
        merged.maximum_contribution == null ||
        merged.maximum_contribution === ""
          ? null
          : Number(merged.maximum_contribution);
    if (
      !Number.isFinite(min) ||
      min < 0 ||
      (max !== null && (!Number.isFinite(max) || max < min))
    )
      throw Error("The maximum contribution must be at least the minimum.");
  }
  return out;
}
