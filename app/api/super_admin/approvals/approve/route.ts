import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { type NextRequest, NextResponse } from "next/server";
import { sendEmail, emailTemplates } from "@/lib/email";
import { calculateSubscriptionEndDate } from "@/lib/utils/subscription";

/**
 * Approve Cooperative Application
 *
 * This route handles MANUAL approval of paid-plan cooperatives by super admins.
 * Trial cooperatives are auto-approved at registration time and never reach this endpoint.
 *
 * Workflow:
 * 1. Validate org exists and is in "pending" state
 * 2. Update organization status to "active" (subscription_status: "pending_payment")
 * 3. Ensure cooperative wallet exists
 * 4. Send approval notification email
 * 5. Log approval activity
 */
export async function POST(request: NextRequest) {
  try {
    const consoleActor = await platformActor();
    if (!consoleActor)
      return NextResponse.json(
        { error: "Active platform administrator with MFA required" },
        { status: 403 },
      );
    const body = await request.json();
    const { orgId } = body;
    const approvedBy = consoleActor.userId;

    if (!orgId) {
      return NextResponse.json(
        { error: "Organization ID required" },
        { status: 400 },
      );
    }

    const supabase = createAdminClient();

    // Step 1: Fetch organization
    const { data: org, error: fetchError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", orgId)
      .single();

    if (fetchError || !org) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 },
      );
    }

    // Guard: already approved/active — idempotent response
    if (org.status === "approved" || org.status === "active") {
      return NextResponse.json({
        success: true,
        message: "Organization is already active",
        data: org,
      });
    }

    // Step 2: Calculate subscription dates (extend from now)
    const subscriptionStartDate = new Date();
    const subscriptionEndDate = org.subscription_plan
      ? calculateSubscriptionEndDate(
          subscriptionStartDate,
          org.subscription_plan as any,
        )
      : new Date(subscriptionStartDate.getTime() + 30 * 24 * 60 * 60 * 1000);

    // Step 3: Update organization to active
    const { data: updatedOrg, error: updateError } = await supabase
      .from("organizations")
      .update({
        status: "active",
        subscription_status: "pending_payment",
        approved_at: new Date().toISOString(),
        approved_by: approvedBy || "super_admin",
        subscription_start_date: subscriptionStartDate.toISOString(),
        subscription_end_date: subscriptionEndDate.toISOString(),
        admin_created: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", orgId)
      .select()
      .single();

    if (updateError) {
      return NextResponse.json(
        { error: `Failed to update organization: ${updateError.message}` },
        { status: 500 },
      );
    }

    // Step 4: Ensure cooperative wallet exists (non-critical — skip if duplicate)
    const { error: walletError } = await supabase
      .from("cooperative_wallets")
      .insert({
        organization_id: org.id,
        balance: 0,
        total_loans_disbursed: 0,
        total_repayments_received: 0,
        total_deposits: 0,
        total_withdrawals: 0,
      });
    if (walletError && !walletError.message?.includes("duplicate")) {
      console.error(
        "[v0] Wallet init error (non-critical):",
        walletError.message,
      );
    }

    let approvalEmailSent = false;
    // Step 5: Send approval email — no new password needed since admin self-registered
    try {
      const siteUrl =
        process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com";
      const delivery = await sendEmail({
        to: org.email,
        subject: `Your TrustCoop cooperative account has been approved — ${org.name}`,
        html: `
          <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px">
            <h2 style="color:#16a34a">Your cooperative has been approved!</h2>
            <p>Dear ${org.name} administrator,</p>
            <p>
              Your cooperative registration has been reviewed and approved by TrustCoop.
              You can now log in and begin managing your cooperative.
            </p>
            <p><strong>Cooperative ID:</strong> ${org.cooperative_id}</p>
            <p><strong>Subscription Plan:</strong> ${org.subscription_plan}</p>
            <div style="margin:24px 0">
              <a href="${siteUrl}/auth/login"
                 style="background:#16a34a;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block">
                Log In Now
              </a>
            </div>
            <p style="color:#6b7280;font-size:14px">
              To activate your subscription, please make payment to the TrustCoop account
              and send proof of payment to support@trustcoopapp.com with your Cooperative ID.
            </p>
          </div>
        `,
      });
      approvalEmailSent = delivery.success;
    } catch (emailError) {
      // Non-critical — approval still succeeds even if email fails
      console.error("[v0] Approval email failed (non-critical):", emailError);
    }

    await recordAdminEvent(
      request,
      consoleActor,
      "cooperative.approved",
      "success",
      { organizationId: orgId },
    );
    return NextResponse.json({
      success: true,
      data: updatedOrg,
      emailSent: approvalEmailSent,
      message: approvalEmailSent
        ? "Cooperative approved successfully. Notification accepted by email provider."
        : "Cooperative approved, but its notification email could not be sent.",
    });
  } catch (error) {
    console.error("[v0] Approve route error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to approve cooperative",
      },
      { status: 500 },
    );
  }
}
