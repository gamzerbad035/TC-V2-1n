import { createAdminClient } from "@/lib/supabase/server";
import { staffCan, type StaffPermission } from "@/lib/staff-permissions";
import type { StaffSession } from "@/lib/staff-auth";
import { cooperativeLogPolicy } from "@/lib/cooperative-plans";
export const staffSections = [
  "overview",
  "members",
  "loans",
  "transactions",
  "audit",
  "reports",
] as const;
export type StaffSection = (typeof staffSections)[number];
export async function staffWorkspace(
  session: StaffSession,
  section: StaffSection,
  page = 1,
  staffOnly = false,
) {
  if (!staffCan(session.role, section)) throw Error("Forbidden");
  const db = createAdminClient();
  const org = session.organizationId;
  const { data: organization, error: orgError } = await db
    .from("organizations")
    .select("subscription_plan")
    .eq("id", org)
    .single();
  if (orgError) throw orgError;
  const policy = cooperativeLogPolicy(organization.subscription_plan);
  const since = new Date(Date.now() - policy.days * 86400000).toISOString();
  if (section === "overview" || section === "reports") {
    const specs: { label: string; query: PromiseLike<any> }[] = [];
    if (staffCan(session.role, "members"))
      specs.push({
        label: "Members",
        query: db
          .from("members")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org)
          .in("status", ["active", "approved"]),
      });
    if (staffCan(session.role, "loans")) {
      specs.push({
        label: "Pending loans",
        query: db
          .from("loans")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org)
          .eq("status", "pending"),
      });
      specs.push({
        label: "Funded loans",
        query: db
          .from("loans")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org)
          .in("status", ["active", "disbursed", "defaulted"]),
      });
    }
    if (staffCan(session.role, "transactions")) {
      let countQuery = db
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org)
        .eq("status", "completed")
        .gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString());
      if (session.role === "cashier")
        countQuery = countQuery
          .not("member_id", "is", null)
          .eq("transaction_type", "deposit");
      specs.push({
        label:
          session.role === "cashier"
            ? "Completed deposits · last 30 days"
            : "Completed ledger entries · last 30 days",
        query: countQuery,
      });
    }
    const results = await Promise.all(
      specs.map(async (spec) => {
        try {
          const r = await spec.query;
          return { label: spec.label, value: r.error ? null : (r.count ?? 0) };
        } catch {
          return { label: spec.label, value: null };
        }
      }),
    );
    return { metrics: results, rows: [], count: 0, days: policy.days };
  }
  let query;
  if (section === "members")
    query = db
      .from("members")
      .select(
        session.role === "cashier"
          ? "id,member_id,full_name,status,created_at"
          : "id,member_id,full_name,email,phone,status,created_at",
        { count: "exact" },
      )
      .eq("organization_id", org)
      .order("created_at", { ascending: false });
  if (section === "loans")
    query = db
      .from("loans")
      .select(
        "id,member_id,loan_amount,balance,status,purpose,duration_months,interest_rate,application_date,next_payment_due_date,members(full_name,member_id),loan_types(name)",
        { count: "exact" },
      )
      .eq("organization_id", org)
      .order("application_date", { ascending: false });
  if (section === "transactions") {
    query = db
      .from("transactions")
      .select(
        "id,member_id,transaction_type,amount,status,description,reference_number,created_at",
        { count: "exact" },
      )
      .eq("organization_id", org)
      .gte("created_at", since)
      .order("created_at", { ascending: false });
    if (session.role === "cashier")
      query = query
        .not("member_id", "is", null)
        .eq("transaction_type", "deposit")
        .eq("status", "completed");
  }
  if (section === "audit")
    query = db
      .from("admin_access_events")
      .select(
        "id,actor_email,event,outcome,ip_address,ip_source,user_agent,created_at,details",
        { count: "exact" },
      )
      .eq("organization_id", org)
      .gte("created_at", since)
      .order("created_at", { ascending: false });
  if (section === "audit" && staffOnly) query = query!.like("event", "staff.%");
  if (!query) throw Error("Section unavailable");
  const { data, error, count } = await query.range(
    (page - 1) * 25,
    page * 25 - 1,
  );
  if (error) throw error;
  const rows =
    section === "audit"
      ? (data || []).map((row: any) => ({
          ...row,
          details:
            row.event === "staff.loan_recommendation"
              ? {
                  loan_id: row.details?.loan_id,
                  recommendation: row.details?.recommendation,
                  notes: row.details?.notes,
                }
              : { login_location: row.details?.login_location },
        }))
      : data || [];
  return { rows, count: count || 0, page, pageSize: 25, days: policy.days };
}
