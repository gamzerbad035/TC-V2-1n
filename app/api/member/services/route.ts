import { publicMember } from "@/lib/public-member";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export async function GET() {
  try {
    const session = await getMemberSession();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();
    const orgId = session.organizationId || session.cooperativeId;

    // Fetch member, organization, services, loan types, and savings programs in parallel
    const [
      memberRes,
      organizationRes,
      servicesRes,
      loanTypesRes,
      savingsProgramsRes,
    ] = await Promise.all([
      supabase.from("members").select("*").eq("id", session.memberId).eq("organization_id", orgId).single(),
      supabase
        .from("organizations")
        .select("id,name,cooperative_id")
        .eq("id", orgId)
        .single(),
      supabase
        .from("cooperative_services")
        .select("*")
        .eq("organization_id", orgId)
        .eq("status", "active")
        .order("created_at", { ascending: false }),
      supabase
        .from("loan_types")
        .select("*")
        .eq("organization_id", orgId)
        .eq("status", "active")
        .order("created_at", { ascending: false }),
      supabase
        .from("savings_programs")
        .select("*")
        .eq("organization_id", orgId)
        .eq("is_active", true)
        .order("created_at", { ascending: false }),
    ]);

    if (
      !memberRes.data ||
      !organizationRes.data ||
      [
        memberRes,
        organizationRes,
        servicesRes,
        loanTypesRes,
        savingsProgramsRes,
      ].some((r) => r.error)
    )
      return NextResponse.json(
        { error: "Cooperative offers could not be loaded. Please retry." },
        { status: 503 },
      );

    return NextResponse.json({
      member: memberRes.data ? publicMember(memberRes.data) : null,
      organization: organizationRes.data,
      services: servicesRes.data || [],
      loanTypes: loanTypesRes.data || [],
      savingsPrograms: (savingsProgramsRes.data || []).map((p) => ({
        ...p,
        min_contribution: p.minimum_contribution,
        max_contribution: p.maximum_contribution,
      })),
    });
  } catch (error) {
    console.error("[v0] Services API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
