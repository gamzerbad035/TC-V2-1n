import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { type NextRequest, NextResponse } from "next/server";
import { sendEmail, emailTemplates } from "@/lib/email";

/**
 * Reject Cooperative Application
 *
 * Complete workflow:
 * 1. Update organization status to "rejected"
 * 2. Store rejection reason
 * 3. Send rejection email to applicant
 * 4. Log rejection activity
 */
export async function POST(request: NextRequest) {
  console.log("[v0] Reject API called");

  try {
    const consoleActor = await platformActor();
    if (!consoleActor)
      return NextResponse.json(
        { error: "Active platform administrator with MFA required" },
        { status: 403 },
      );
    const body = await request.json();
    console.log("[v0] Request body:", body);

    const { orgId, reason } = body;
    const rejectedBy = consoleActor.userId;

    if (!orgId) {
      console.log("[v0] No orgId provided");
      return NextResponse.json(
        { error: "Organization ID required" },
        { status: 400 },
      );
    }

    if (!reason || !reason.trim()) {
      console.log("[v0] No reason provided");
      return NextResponse.json(
        { error: "Rejection reason required" },
        { status: 400 },
      );
    }

    console.log("[v0] Creating admin client...");
    const supabase = createAdminClient();

    // Get organization details first
    console.log("[v0] Fetching organization:", orgId);
    const { data: org, error: fetchError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", orgId)
      .single();

    if (fetchError) {
      console.error("[v0] Error fetching org:", fetchError);
      return NextResponse.json(
        {
          error: `Organization fetch failed: ${fetchError.message}`,
        },
        { status: 404 },
      );
    }

    if (!org) {
      console.log("[v0] Organization not found");
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 },
      );
    }

    console.log(
      "[v0] Found organization:",
      org.name,
      "Current status:",
      org.status,
    );

    // Check if already processed
    if (org.status === "rejected") {
      console.log("[v0] Organization already rejected");
      return NextResponse.json(
        {
          error: "Organization already rejected",
          data: org,
        },
        { status: 400 },
      );
    }

    if (org.status === "approved" || org.status === "active") {
      console.log("[v0] Cannot reject approved organization");
      return NextResponse.json(
        {
          error: "Cannot reject an approved organization",
        },
        { status: 400 },
      );
    }

    // Update organization status
    console.log("[v0] Updating organization status to rejected...");
    const { data: updateData, error: updateError } = await supabase
      .from("organizations")
      .update({
        status: "rejected",
        rejection_reason: reason.trim(),
        rejected_by: rejectedBy || "super_admin",
        rejected_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", orgId)
      .select()
      .single();

    if (updateError) {
      console.error("[v0] Error rejecting org:", updateError);
      return NextResponse.json(
        {
          error: `Update failed: ${updateError.message}`,
        },
        { status: 500 },
      );
    }

    console.log("[v0] Update result:", updateData);

    let rejectionEmailSent = false;
    // Send rejection email
    console.log("[v0] Sending rejection email...");
    try {
      const delivery = await sendEmail({
        to: org.email,
        ...emailTemplates.cooperativeRejected({
          cooperativeName: org.name,
          reason: reason.trim(),
          contactEmail: `support@${process.env.NEXT_PUBLIC_SITE_URL?.replace("https://", "") || "trustcoopapp.com"}`,
        }),
      });
      rejectionEmailSent = delivery.success;
    } catch (emailError) {
      console.error(
        "[v0] Error sending rejection email (non-critical):",
        emailError,
      );
      // Don't fail the rejection if email fails
    }

    await recordAdminEvent(
      request,
      consoleActor,
      "cooperative.rejected",
      "success",
      { organizationId: orgId },
    );
    return NextResponse.json({
      success: true,
      data: updateData,
      emailSent: rejectionEmailSent,
      message:
        "Cooperative application rejected. Notification sent to applicant.",
    });
  } catch (error) {
    console.error("[v0] Reject error:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to reject",
      },
      { status: 500 },
    );
  }
}
