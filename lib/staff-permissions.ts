import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription";
export const STAFF_ROLES = {
  admin: {
    label: "Operations administrator",
    description:
      "Member directory, live member support, loan review and decisions, financial records and audit review.",
  },
  loan_officer: {
    label: "Loan officer",
    description:
      "Member directory, loan assessment, approval and rejection; owner funding remains separate.",
  },
  auditor: {
    label: "Auditor",
    description: "Read-only loan, member, financial and audit records.",
  },
  account_officer: {
    label: "Accounts officer",
    description:
      "Read-only member and financial records, reports and reconciliation.",
  },
  cashier: {
    label: "Payment desk",
    description:
      "View member identities and verified payment records. No manual credits or debits.",
  },
} as const;
export type StaffRole = keyof typeof STAFF_ROLES;
export type StaffPermission =
  | "support"
  | "overview"
  | "members"
  | "loans"
  | "decide_loans"
  | "recommend"
  | "transactions"
  | "audit"
  | "reports";
const grants: Record<StaffRole, readonly StaffPermission[]> = {
  admin: [
    "support",
    "overview",
    "members",
    "loans",
    "recommend",
    "decide_loans",
    "transactions",
    "audit",
    "reports",
  ],
  loan_officer: ["overview", "members", "loans", "recommend", "decide_loans"],
  auditor: ["overview", "members", "loans", "transactions", "audit", "reports"],
  account_officer: ["overview", "members", "transactions", "reports"],
  cashier: ["overview", "members", "transactions"],
};
export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === "string" && Object.hasOwn(STAFF_ROLES, value);
}
export function staffCan(
  role: string | { role: string; duties?: Duty[] },
  permission: StaffPermission,
) {
  if (typeof role !== "string") {
    const list = assignedDuties(role.role, role.duties);
    return list.length > 0 && dutyGrants(list).includes(permission);
  }
  return isStaffRole(role) && grants[role].includes(permission);
}
export function staffPlan(plan: string) {
  const config = SUBSCRIPTION_PLANS[plan as keyof typeof SUBSCRIPTION_PLANS];
  return {
    enabled: config?.tier === "standard" || config?.tier === "premium",
    maxSeats: config?.maxAdmins ?? (config?.tier === "premium" ? null : 1),
  };
}
export function staffSubscriptionActive(
  org: {
    status?: string;
    subscription_plan?: string;
    subscription_status?: string;
    subscription_end_date?: string | null;
  },
  now = Date.now(),
) {
  return (
    ["active", "approved"].includes(org.status || "") &&
    staffPlan(org.subscription_plan || "").enabled &&
    org.subscription_status === "active" &&
    Number.isFinite(Date.parse(org.subscription_end_date || "")) &&
    Date.parse(org.subscription_end_date!) > now
  );
}

export const DUTIES = {
  ...STAFF_ROLES,
  support: {
    label: "Member support",
    description: "Respond to live member conversations in this cooperative.",
  },
  assessment: {
    label: "Loan assessment",
    description:
      "Read loan files and submit recommendations without approval rights.",
  },
} as const;
export type Duty = keyof typeof DUTIES;
export function validDuties(value: unknown): value is Duty[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= Object.keys(DUTIES).length &&
    new Set(value).size === value.length &&
    value.every((k) => typeof k === "string" && Object.hasOwn(DUTIES, k)) &&
    (!value.includes("admin") || value.length === 1)
  );
}
// Keep a compatible primary role for the database's loan decision and assessment checks.
export function primaryRole(list: Duty[]): StaffRole {
  if (list.includes("admin")) return "admin";
  if (list.includes("loan_officer") || list.includes("assessment"))
    return "loan_officer";
  if (list.includes("auditor")) return "auditor";
  if (list.includes("account_officer")) return "account_officer";
  return "cashier";
}
export function assignedDuties(role: string, value?: unknown): Duty[] {
  if (value === undefined) return isStaffRole(role) ? [role] : [];
  return validDuties(value) && primaryRole(value) === role ? value : [];
}
export function dutyLabel(list: Duty[]) {
  return list.map((d) => DUTIES[d].label).join(" · ");
}
export function dutyGrants(list: Duty[]): StaffPermission[] {
  const set = new Set<StaffPermission>(["overview"]);
  for (const key of list) {
    if (key === "support") set.add("support");
    else if (key === "assessment") {
      set.add("members");
      set.add("loans");
      set.add("recommend");
    } else for (const p of grants[key]) set.add(p);
  }
  return [...set];
}
