import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { memberRuleFields } from "@/lib/lending-rules";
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

    // Use organizationId (UUID) as primary, fallback to cooperativeId if needed
    const orgId = session.organizationId || session.cooperativeId;

    const { data: plan, error: planError } = await supabase
      .from("organizations")
      .select(
        "status,subscription_plan,subscription_status,subscription_end_date",
      )
      .eq("id", orgId)
      .single();
    if (planError || !plan) throw Error("Plan unavailable");
    if (!staffSubscriptionActive(plan))
      return NextResponse.json(
        { loanTypes: [], planLimited: true },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    const { data: loanTypes, error: loanTypesError } = await supabase
      .from("loan_types")
      .select(memberRuleFields)
      .eq("organization_id", orgId)
      .eq("status", "active")
      .order("name");

    if (loanTypesError) {
      console.error("[v0] Error fetching loan types:", loanTypesError);
      return NextResponse.json(
        {
          error: "Failed to fetch loan types",
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        loanTypes: loanTypes || [],
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Loan types API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
