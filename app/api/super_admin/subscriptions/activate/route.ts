import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
  getSubscriptionDuration,
} from "@/lib/utils/subscription";

export async function POST(request: Request) {
  try {
    const consoleActor = await platformActor();
    if (!consoleActor)
      return NextResponse.json(
        { error: "Active platform administrator with MFA required" },
        { status: 403 },
      );
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify super admin
    const adminClient = createAdminClient();
    const { data: superAdmin } = await adminClient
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
    const { organizationId, paymentReference, planMonths } = body;

    if (!organizationId) {
      return NextResponse.json(
        { error: "Organization ID is required" },
        { status: 400 },
      );
    }

    // Get organization details
    const { data: org, error: orgError } = await adminClient
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single();

    if (orgError || !org) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 },
      );
    }

    // Validate the current subscription plan
    const currentPlan = org.subscription_plan as SubscriptionPlan;
    if (!currentPlan || !SUBSCRIPTION_PLANS[currentPlan]) {
      return NextResponse.json(
        { error: `Invalid subscription plan stored: ${currentPlan}` },
        { status: 400 },
      );
    }

    // Calculate subscription duration from the actual plan
    const durationMonths = planMonths || getSubscriptionDuration(currentPlan);
    const subscriptionEndDate = new Date();
    subscriptionEndDate.setMonth(
      subscriptionEndDate.getMonth() + durationMonths,
    );

    console.log(
      `[Subscription Activation] Organization: ${org.name} (${organizationId}), Plan: ${currentPlan}, Duration: ${durationMonths} months`,
    );

    // Update organization - PRESERVE the subscription_plan
    const { error: updateError } = await adminClient
      .from("organizations")
      .update({
        subscription_status: "active",
        status: "active",
        subscription_plan: currentPlan, // PRESERVE the cooperative's actual selected plan
        subscription_start_date: new Date().toISOString(),
        subscription_end_date: subscriptionEndDate.toISOString(),
        approved_at: new Date().toISOString(),
      })
      .eq("id", organizationId);

    if (updateError) {
      console.error("Error updating organization:", updateError);
      return NextResponse.json(
        { error: "Failed to activate subscription" },
        { status: 500 },
      );
    }

    // Create cooperative wallet if it doesn't exist
    const { data: existingWallet } = await adminClient
      .from("cooperative_wallets")
      .select("id")
      .eq("organization_id", organizationId)
      .single();

    if (!existingWallet) {
      await adminClient.from("cooperative_wallets").insert({
        organization_id: organizationId,
        balance: 0,
        total_deposits: 0,
        total_withdrawals: 0,
        total_loans_disbursed: 0,
        total_repayments_received: 0,
      });
    }

    // Get plan details for logging
    const planDetails = SUBSCRIPTION_PLANS[currentPlan];

    // Log activity
    await adminClient.from("staff_activity_logs").insert({
      user_id: user.id,
      staff_name: superAdmin.full_name,
      staff_email: superAdmin.email,
      staff_role: "super_admin",
      action: "activate_subscription",
      action_category: "subscription",
      target_type: "organization",
      target_id: organizationId,
      target_name: org.name,
      details: {
        plan: currentPlan,
        plan_name: planDetails.name,
        price_naira: planDetails.priceNaira,
        months: durationMonths,
        end_date: subscriptionEndDate.toISOString(),
        payment_reference: paymentReference || null,
      },
      is_platform_level: true,
    });

    await recordAdminEvent(
      request,
      consoleActor,
      "subscription.activated",
      "success",
      { organizationId: organizationId },
    );

    return NextResponse.json({
      success: true,
      message: `${planDetails.name} subscription activated for ${org.name} until ${subscriptionEndDate.toLocaleDateString()}`,
      subscription_end_date: subscriptionEndDate.toISOString(),
      subscription_plan: currentPlan,
      plan_details: planDetails,
    });
  } catch (error) {
    console.error("Error activating subscription:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
