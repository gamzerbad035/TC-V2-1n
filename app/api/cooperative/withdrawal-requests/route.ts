import { walletMode } from "@/lib/cooperative-wallet";
import { savingsRequestBalances } from "@/lib/member-savings-snapshot";
import { cooperativeActor } from "@/lib/console/server";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await cooperativeActor();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative administrator required" },
        { status: 401 },
      );
    const adminClient = createAdminClient();
    const mode = await walletMode(actor.organizationId);
    const { data: requests, error } = await adminClient
      .from("withdrawal_requests")
      .select(
        `
        id,member_id,savings_plan_id,amount,reason,status,release_destination,
        rejection_reason,processed_at,created_at,
        members (id,full_name,first_name,last_name,member_id),
        savings_plans (
          id,
          plan_name,
          current_amount,
          target_amount
        )
      `,
      )
      .eq("organization_id", actor.organizationId)
      .eq("financial_mode", mode)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching withdrawal requests:", error);
      return NextResponse.json(
        { error: "Failed to fetch requests" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      mode,
      requests: await savingsRequestBalances(
        actor.organizationId,
        requests || [],
      ),
    });
  } catch (error) {
    console.error("Withdrawal requests API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
