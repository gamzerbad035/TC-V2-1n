import { walletMode } from "@/lib/cooperative-wallet";
import { staffTestLedger } from "@/lib/staff-finance";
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
  loanStatus = "all",
) {
  if (!staffCan(session, section)) throw Error("Forbidden");
  const db = createAdminClient();
  const org = session.organizationId;
  const paymentDesk =
    staffCan(session, "transactions") && !staffCan(session, "reports");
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
    if (staffCan(session, "members"))
      specs.push({
        label: "Members",
        query: db
          .from("members")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org)
          .in("status", ["active", "approved"]),
      });
    if (staffCan(session, "loans")) {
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
    if (staffCan(session, "support"))
      specs.push({
        label: "Waiting support chats",
        query: db
          .from("support_conversations")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org)
          .eq("channel", "members")
          .eq("status", "waiting"),
      });
    if (staffCan(session, "transactions")) {
      let countQuery = db
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org)
        .eq("status", "completed")
        .gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString());
      if (paymentDesk)
        countQuery = countQuery
          .not("member_id", "is", null)
          .eq("transaction_type", "deposit");
      if ((await walletMode(org)) === "test") {
        specs.push({
          label: paymentDesk
            ? "Completed deposits · last 30 days"
            : "Completed ledger entries · last 30 days",
          query: staffTestLedger(
            org,
            paymentDesk ? "cashier" : session.role,
            new Date(Date.now() - 30 * 86400000).toISOString(),
            1,
            true,
          ).then((x) => ({ count: x.count })),
        });
      } else
        specs.push({
          label: paymentDesk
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
  const canExport =
    staffCan(session, "reports") && (section !== "audit" || policy.export);
  if (section === "transactions" && (await walletMode(org)) === "test")
    return {
      ...(await staffTestLedger(
        org,
        paymentDesk ? "cashier" : session.role,
        since,
        page,
      )),
      page,
      pageSize: 25,
      days: policy.days,
      canExport,
    };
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
        "id,member_id,loan_type_id,loan_amount,balance,status,purpose,duration_months,interest_rate,application_date,next_payment_due_date",
        { count: "exact" },
      )
      .eq("organization_id", org)
      .order("application_date", { ascending: false });
  if (section === "loans" && loanStatus !== "all") {
    if (
      ![
        "pending",
        "approved",
        "rejected",
        "active",
        "disbursed",
        "defaulted",
        "completed",
      ].includes(loanStatus)
    )
      throw Error("Invalid loan status");
    query = query!.eq("status", loanStatus);
  }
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
    if (paymentDesk)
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
  if (section === "loans" && data?.length) {
    const memberIds = [...new Set(data.map((x: any) => x.member_id))],
      typeIds = [
        ...new Set(data.map((x: any) => x.loan_type_id).filter(Boolean)),
      ];
    const [members, types] = await Promise.all([
      db
        .from("members")
        .select("id,full_name,member_id")
        .eq("organization_id", org)
        .in("id", memberIds),
      typeIds.length
        ? db
            .from("loan_types")
            .select("id,name")
            .eq("organization_id", org)
            .in("id", typeIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (members.error || types.error) throw Error("Loan details unavailable");
    const mm = new Map((members.data || []).map((x) => [x.id, x])),
      tm = new Map((types.data || []).map((x) => [x.id, x]));
    return {
      rows: data.map((x: any) => ({
        ...x,
        members: mm.get(x.member_id) || null,
        loan_types: tm.get(x.loan_type_id) || null,
      })),
      count: count || 0,
      page,
      pageSize: 25,
      days: policy.days,
      canExport,
    };
  }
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
  return {
    rows,
    count: count || 0,
    page,
    pageSize: 25,
    days: policy.days,
    canExport,
  };
}
