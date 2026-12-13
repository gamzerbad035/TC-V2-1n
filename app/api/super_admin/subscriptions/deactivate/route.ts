import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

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
    const { organizationId, reason } = body;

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

    // Update organization
    const { error: updateError } = await adminClient
      .from("organizations")
      .update({
        subscription_status: "suspended",
        status: "suspended",
      })
      .eq("id", organizationId);

    if (updateError) {
      console.error("Error updating organization:", updateError);
      return NextResponse.json(
        { error: "Failed to deactivate subscription" },
        { status: 500 },
      );
    }

    // Log activity
    await adminClient.from("staff_activity_logs").insert({
      user_id: user.id,
      staff_name: superAdmin.full_name,
      staff_email: superAdmin.email,
      staff_role: "super_admin",
      action: "deactivate_subscription",
      action_category: "subscription",
      target_type: "organization",
      target_id: organizationId,
      target_name: org.name,
      details: {
        reason: reason || "Manual deactivation",
        previous_status: org.subscription_status,
      },
      is_platform_level: true,
    });

    await recordAdminEvent(
      request,
      consoleActor,
      "subscription.deactivated",
      "success",
      { organizationId: organizationId },
    );

    return NextResponse.json({
      success: true,
      message: `${org.name} has been deactivated`,
    });
  } catch (error) {
    console.error("Error deactivating subscription:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
