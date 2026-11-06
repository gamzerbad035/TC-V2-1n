import { programmeMode } from "@/lib/programme-mode";
import type { SupabaseClient } from "@supabase/supabase-js";
// The historical table has no foreign keys. Load related records explicitly,
// always within the authenticated cooperative, rather than requesting REST embeds.
export async function cooperativeEnrollmentHistory(
  db: SupabaseClient,
  organizationId: string,
) {
  const mode = await programmeMode(organizationId);
  async function rows(table: string) {
    if (table === "savings_program_enrollments" && mode === "test") return [];
    const result: any[] = [];
    for (let offset = 0; ; offset += 1000) {
      let query = db
        .from(table)
        .select("*")
        .eq("organization_id", organizationId);
      if (table === "member_program_enrollments")
        query = query.eq("financial_mode", mode);
      const { data, error } = await query

        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(offset, offset + 999);
      if (error)
        throw Error("Enrolment history could not be loaded. Please retry.");
      result.push(...(data || []));
      if (!data || data.length < 1000) return result;
    }
  }
  const [current, legacy] = await Promise.all([
    rows("member_program_enrollments"),
    rows("savings_program_enrollments"),
  ]);
  const keys = new Set(current.map((e) => `${e.member_id}:${e.program_id}`));
  const combined = current.map((e) => ({
    ...e,
    status: e.enrollment_status,
    savings_program_id: e.program_id,
    contribution_amount: Number(e.auto_deduct_amount || 0),
    contribution_frequency: e.auto_deduct_frequency || "flexible",
    next_contribution_date: e.next_auto_deduct_date,
  }));
  for (const e of legacy) {
    const key = `${e.member_id}:${e.savings_program_id}`;
    if (keys.has(key)) continue;
    keys.add(key);
    combined.push({
      ...e,
      program_id: e.savings_program_id,
      enrollment_status: e.status,
      contribution_amount: Number(e.contribution_amount || 0),
    });
  }
  async function related(table: string, ids: string[], select: string) {
    const result: any[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await db
        .from(table)
        .select(select)
        .eq("organization_id", organizationId)
        .in("id", ids.slice(i, i + 200));
      if (error)
        throw Error("Enrolment details could not be loaded. Please retry.");
      result.push(...(data || []));
    }
    return new Map(result.map((row) => [row.id, row]));
  }
  const [members, programs] = await Promise.all([
    related(
      "members",
      [...new Set(combined.map((e) => e.member_id))],
      "id,member_id,first_name,last_name,full_name,email,phone",
    ),
    related(
      "savings_programs",
      [...new Set(combined.map((e) => e.savings_program_id))],
      "id,program_name,description,is_active",
    ),
  ]);
  return combined
    .map((e) => ({
      ...e,
      total_contributed: Number(e.total_contributed || 0),
      members: members.get(e.member_id) || {
        id: e.member_id,
        member_id: "Unavailable",
        full_name: "Member record unavailable",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
      },
      savings_programs: {
        ...(programs.get(e.savings_program_id) || {}),
        name:
          programs.get(e.savings_program_id)?.program_name ||
          "Programme record unavailable",
      },
    }))
    .sort(
      (a, b) =>
        Date.parse(b.created_at || b.enrollment_date || 0) -
        Date.parse(a.created_at || a.enrollment_date || 0),
    );
}
