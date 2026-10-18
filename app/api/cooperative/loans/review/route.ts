import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { createCooperativeClient } from "@/lib/cooperative-client";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// GET - Fetch loans pending review
export async function GET(request: Request) {
  try {
    const supabase = await createCooperativeClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "pending";
    const orgId = searchParams.get("org_id");

    if (!orgId) {
      return NextResponse.json(
        { error: "Organization ID is required" },
        { status: 400 },
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", orgId)
      .eq("user_id", user.id)
      .single();

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Fetch loans with member details and guarantors
    const { data: loans, error } = await supabase
      .from("loans")
      .select(
        "*, members(id,full_name,email,phone,member_id), loan_guarantor_approvals(*), loan_status_history(*)",
      )
      .eq("organization_id", orgId)
      .eq("status", status === "pending_approval" ? "pending" : status)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching loans:", error);
      return NextResponse.json(
        { error: "Failed to fetch loans" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      loans: (loans || []).map((l) => ({
        ...l,
        amount: l.loan_amount,
        loan_term_months: l.duration_months,
        loan_guarantors: l.loan_guarantor_approvals || [],
      })),
    });
  } catch (error) {
    console.error("Error in loans review GET:", error);
    return NextResponse.json(
      { error: "Failed to fetch loans" },
      { status: 500 },
    );
  }
}

// POST - Approve or reject loan

export async function POST(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  const { loanId, action, notes } = await request.json();
  if (
    typeof loanId !== "string" ||
    !["approve", "reject"].includes(action) ||
    (notes && typeof notes !== "string")
  )
    return NextResponse.json(
      { error: "Valid loan decision required" },
      { status: 400 },
    );
  const { data, error } = await createAdminClient().rpc(
    "decide_cooperative_loan",
    {
      p_org: actor.organizationId,
      p_loan: loanId,
      p_actor: actor.userId,
      p_action: action,
      p_notes: (notes || "").slice(0, 1000),
    },
  );
  if (error)
    return NextResponse.json(
      {
        error:
          error.code === "P0001"
            ? error.message
            : "Decision unavailable; no changes were saved",
      },
      { status: 409 },
    );
  await recordAdminEvent(request, actor, "loan." + action, "success", {
    loanId,
  });
  return NextResponse.json({ ...data, message: "Loan " + data.status });
}
