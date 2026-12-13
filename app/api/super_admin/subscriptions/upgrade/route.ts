import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription";

export async function POST(request: Request) {
  try {
    const consoleActor = await platformActor();
    if (!consoleActor)
      return NextResponse.json(
        { error: "Active platform administrator with MFA required" },
        { status: 403 },
      );
    const supabase = await createClient();
    const adminClient = createAdminClient();

    // Check if user is super admin
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: superAdmin } = await supabase
      .from("super_admins")
      .select("*")
      .eq("user_id", user.id)
      .single();

    if (!superAdmin) {
      return NextResponse.json(
        { error: "Administrative access is required." },
        { status: 403 },
      );
    }

    const body = await request.json();
    const { organizationId, newPlan, paymentReference, notes } = body;

    if (!organizationId || !newPlan) {
      return NextResponse.json(
        { error: "Organization ID and new plan are required" },
        { status: 400 },
      );
    }

    // Validate the new plan exists
    if (!SUBSCRIPTION_PLANS[newPlan as keyof typeof SUBSCRIPTION_PLANS]) {
      return NextResponse.json(
        { error: "Invalid subscription plan" },
        { status: 400 },
      );
    }

    console.log("[v0] Administrative account upgrading subscription:", {
      organizationId,
      newPlan,
    });

    // Get current organization details
    const { data: organization, error: orgError } = await adminClient
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single();

    if (orgError || !organization) {
      console.error("[v0] Organization not found:", orgError);
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 },
      );
    }

    const oldPlan = organization.subscription_plan || "standard_annual";
    const oldPlanDetails =
      SUBSCRIPTION_PLANS[oldPlan as keyof typeof SUBSCRIPTION_PLANS];
    const newPlanDetails =
      SUBSCRIPTION_PLANS[newPlan as keyof typeof SUBSCRIPTION_PLANS];

    // Calculate new end date based on upgrade logic
    let newEndDate: Date;
    const currentEndDate = organization.subscription_end_date
      ? new Date(organization.subscription_end_date)
      : new Date();
    const today = new Date();

    // Smart upgrade logic
    if (
      currentEndDate > today &&
      organization.subscription_status === "active"
    ) {
      // If they have active time remaining, extend from current end date
      newEndDate = new Date(currentEndDate);
      newEndDate.setMonth(
        newEndDate.getMonth() + newPlanDetails.durationMonths,
      );
      console.log(
        "[v0] Extending from current end date:",
        currentEndDate,
        "to",
        newEndDate,
      );
    } else {
      // If expired or no active subscription, start from today
      newEndDate = new Date(today);
      newEndDate.setMonth(
        newEndDate.getMonth() + newPlanDetails.durationMonths,
      );
      console.log("[v0] Starting new subscription from today");
    }

    // Update organization with new plan
    const { error: updateError } = await adminClient
      .from("organizations")
      .update({
        subscription_plan: newPlan,
        subscription_tier: newPlanDetails.tier,
        subscription_status: "active",
        subscription_start_date:
          organization.subscription_start_date || new Date().toISOString(),
        subscription_end_date: newEndDate.toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", organizationId);

    if (updateError) {
      console.error("[v0] Error updating subscription:", updateError);
      return NextResponse.json(
        {
          error: "Failed to update subscription",
          details: updateError.message,
        },
        { status: 500 },
      );
    }

    // Record the change in history
    const { error: historyError } = await adminClient
      .from("subscription_change_history")
      .insert({
        organization_id: organizationId,
        old_plan: oldPlan,
        new_plan: newPlan,
        change_type: "upgrade",
        approved_by: user.id,
        status: "completed",
        amount: newPlanDetails.priceNaira,
        payment_reference: paymentReference || null,
        payment_method: "manual",
        notes:
          notes ||
          `Subscription upgraded from ${oldPlanDetails.name} to ${newPlanDetails.name}`,
        old_end_date: organization.subscription_end_date,
        new_end_date: newEndDate.toISOString(),
        processed_at: new Date().toISOString(),
      });

    if (historyError) {
      console.error("[v0] Error recording history:", historyError);
      // Don't fail the request if history fails
    }

    console.log("[v0] Subscription upgraded successfully:", {
      organizationId,
      organizationName: organization.name,
      oldPlan,
      newPlan,
      oldEndDate: organization.subscription_end_date,
      newEndDate: newEndDate.toISOString(),
      upgradedBy: user.email,
    });

    await recordAdminEvent(
      request,
      consoleActor,
      "subscription.upgraded",
      "success",
      { organizationId: organizationId },
    );

    return NextResponse.json({
      success: true,
      message: `Subscription upgraded successfully to ${newPlanDetails.name}`,
      data: {
        organizationName: organization.name,
        cooperativeId: organization.cooperative_id,
        oldPlan: oldPlanDetails.name,
        newPlan: newPlanDetails.name,
        oldPrice: oldPlanDetails.priceNaira,
        newPrice: newPlanDetails.priceNaira,
        priceDifference: newPlanDetails.priceNaira - oldPlanDetails.priceNaira,
        newEndDate: newEndDate.toISOString(),
        daysExtended: Math.floor(
          (newEndDate.getTime() - currentEndDate.getTime()) /
            (1000 * 60 * 60 * 24),
        ),
      },
    });
  } catch (error) {
    console.error("[v0] Error in upgrade subscription API:", error);
    return NextResponse.json(
      {
        error: "Failed to upgrade subscription",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
