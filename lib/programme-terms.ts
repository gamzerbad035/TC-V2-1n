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

import { savingsAmount } from "@/lib/savings-goal";
export const formats = {
  flexible: "Flexible savings",
  fixed: "Fixed term",
  target: "Group target",
  thrift: "Thrift savings",
  investment: "Investment",
};
export const intervals = {
  flexible: "Any time",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  "one-time": "One-time",
};
export function programmeStatus(p: Record<string, any>, now = new Date()) {
  if (!p.is_active) return p.metadata?.draft ? "Draft" : "Paused";
  if (p.maturity_date && programmeDate(p.maturity_date) < savingsDay(now))
    return "Matured";
  if (!p.enrollment_open || Date.parse(p.enrollment_end_date) < +now)
    return "Closed";
  if (Date.parse(p.enrollment_start_date) > +now) return "Scheduled";
  if (
    p.max_participants &&
    Number(p.current_participants) >= Number(p.max_participants)
  )
    return "Full";
  return "Open";
}
export function releaseTime(
  enrolled: string,
  days: number,
  maturity?: string | null,
) {
  return Math.max(
    days > 0 ? Date.parse(enrolled) + days * 86400000 : 0,
    maturity ? Date.parse(programmeDate(maturity) + "T00:00:00+01:00") : 0,
  );
}
export function releaseText(p: Record<string, any>) {
  const rules = [
    p.lock_in_period_days > 0
      ? p.lock_in_period_days + " days after joining"
      : "",
    p.maturity_date
      ? new Date(
          programmeDate(p.maturity_date) + "T12:00:00Z",
        ).toLocaleDateString("en-GB", {
          dateStyle: "medium",
          timeZone: "Africa/Lagos",
        })
      : "",
  ].filter(Boolean);
  return rules.length === 2
    ? "Later of " + rules.join(" and ")
    : rules[0] || "Any time";
}
export function programmeInput(
  body: Record<string, any>,
  old?: Record<string, any>,
) {
  const p = { ...old, ...body };
  const text = (v: unknown, size: number) => {
    if (typeof v !== "string" || v.trim().length > size)
      throw Error("Check the programme name and description.");
    return v.trim();
  };
  const amount = (v: unknown, label: string, required = false) => {
    if (!required && (v == null || v === "")) return null;
    const n = savingsAmount(v);
    if (n === null)
      throw Error(
        "Enter a positive " + label + " with up to two decimal places.",
      );
    return n;
  };
  const count = (v: unknown, label: string, zero = false) => {
    if (v == null || v === "") return zero ? 0 : null;
    if (
      !/^\d+$/.test(String(v)) ||
      Number(v) < (zero ? 0 : 1) ||
      Number(v) > 2147483647
    )
      throw Error("Enter a valid whole number for " + label + ".");
    return Number(v);
  };
  const program_name = text(p.program_name, 100),
    description = text(p.description ?? "", 800);
  if (!program_name) throw Error("Enter a programme name.");
  const program_type = p.program_type ?? "flexible",
    contribution_frequency = p.contribution_frequency ?? "flexible";
  if (
    !Object.hasOwn(formats, program_type) ||
    !Object.hasOwn(intervals, contribution_frequency)
  )
    throw Error("Choose a programme type and contribution frequency.");
  for (const k of [
    "enrollment_open",
    "is_active",
    "auto_deduct_enabled",
    "draft",
  ])
    if (k in body && typeof body[k] !== "boolean")
      throw Error("Check the programme options.");
  const minimum_contribution = amount(
      p.minimum_contribution,
      "minimum contribution",
      true,
    )!,
    maximum_contribution = amount(
      p.maximum_contribution,
      "maximum contribution",
    ),
    total_contributions_target = amount(
      p.total_contributions_target,
      "group target",
    );
  const dates = programmeTerms(body, old),
    lock_in_period_days = count(p.lock_in_period_days, "lock-in days", true);
  if (
    total_contributions_target &&
    total_contributions_target < minimum_contribution
  )
    throw Error(
      "The group target must cover at least one minimum contribution.",
    );
  if (program_type === "target" && !total_contributions_target)
    throw Error("Enter the target for the whole cooperative.");
  if (program_type === "fixed" && !lock_in_period_days && !p.maturity_date)
    throw Error(
      "Set a maturity date or a holding period for fixed-term savings.",
    );
  const is_active = body.draft ? false : p.is_active !== false,
    enrollment_open = is_active && p.enrollment_open !== false;
  if (
    enrollment_open &&
    [p.enrollment_end_date, p.maturity_date].some(
      (d) => d && programmeDate(d) < savingsDay(),
    )
  )
    throw Error(
      "Choose future closing and maturity dates before opening enrolment.",
    );
  const interest_rate = Number(p.interest_rate || 0),
    interest_calculation_method = p.interest_calculation_method || "none",
    interest_period = p.interest_period || "monthly";
  if (
    !Number.isFinite(interest_rate) ||
    interest_rate < 0 ||
    interest_rate > 100 ||
    !["none", "simple", "compound"].includes(interest_calculation_method) ||
    !["daily", "monthly", "quarterly", "annually"].includes(interest_period) ||
    interest_rate > 0 !== (interest_calculation_method !== "none")
  )
    throw Error("Check the interest rate and calculation method.");
  return {
    ...dates,
    program_name,
    description: description || null,
    minimum_contribution,
    maximum_contribution,
    total_contributions_target,
    program_type,
    contribution_frequency,
    auto_deduct_enabled: p.auto_deduct_enabled === true,
    lock_in_period_days,
    max_participants: count(p.max_participants, "member capacity"),
    is_active,
    enrollment_open,
    interest_rate,
    interest_calculation_method,
    interest_period,
    program_duration_months: count(p.program_duration_months, "duration"),
    metadata: {
      ...old?.metadata,
      draft: !is_active && (body.draft ?? old?.metadata?.draft ?? false),
    },
  };
}
