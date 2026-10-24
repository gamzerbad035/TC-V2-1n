import { createAdminClient } from "@/lib/supabase/server";
export async function staffAssessments(
  org: string,
  loan: string,
  staff?: string,
) {
  const db = createAdminClient();
  const check = await db
    .from("loans")
    .select("id")
    .eq("id", loan)
    .eq("organization_id", org)
    .maybeSingle();
  if (check.error || !check.data) throw Error("Loan unavailable");
  let q = db
    .from("staff_loan_assessments")
    .select("id,staff_id,staff_name,staff_role,recommendation,notes,created_at")
    .eq("organization_id", org)
    .eq("loan_id", loan)
    .order("created_at", { ascending: false })
    .limit(25);
  if (staff) q = q.eq("staff_id", staff);
  const r = await q;
  if (r.error) throw Error("Assessments unavailable");
  let decisions = db
    .from("staff_loan_decisions")
    .select("id,staff_id,staff_name,staff_role,action,notes,created_at")
    .eq("organization_id", org)
    .eq("loan_id", loan)
    .order("created_at", { ascending: false })
    .limit(25);
  if (staff) decisions = decisions.eq("staff_id", staff);
  const decided = await decisions;
  if (decided.error) throw Error("Loan decision history unavailable");
  const decisionHistory = (decided.data || []).map((row) => ({
    ...row,
    recommendation: row.action,
    kind: "decision",
  }));
  // Preserve assessments recorded by the previous audit-only workflow.
  let legacy = db
    .from("admin_access_events")
    .select("id,actor_email,details,created_at")
    .eq("organization_id", org)
    .eq("event", "staff.loan_recommendation")
    .eq("details->>loan_id", loan)
    .order("created_at", { ascending: false })
    .limit(25);
  if (staff) legacy = legacy.eq("details->>staff_id", staff);
  const old = await legacy;
  if (old.error) throw Error("Earlier assessments unavailable");
  const history = (old.data || [])
    .filter((x) => !x.details?.assessment_id)
    .map((x) => ({
      id: x.id,
      staff_id: x.details?.staff_id,
      staff_name: x.details?.staff_name || x.actor_email,
      staff_role: x.details?.role,
      recommendation: x.details?.recommendation,
      notes: x.details?.notes,
      created_at: x.created_at,
    }));
  return [...decisionHistory, ...(r.data || []), ...history]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, 25);
}
