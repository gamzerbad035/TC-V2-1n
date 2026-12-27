import { getAdminSession } from "@/lib/admin-auth";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendActivitySMS } from "@/lib/activity-sms";

// Generate a 10-digit numeric account number (no TC- prefix)

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: memberId } = await params;
    const session = await getAdminSession();
    const organizationId = session.organizationId;
    const approvedBy = session.userId;

    if (!memberId || !organizationId) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    const supabase = createAdminClient();

    // Check member exists and belongs to organization
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select(
        "id, email, phone, full_name, first_name, last_name, status, organization_id, member_id, virtual_account_number",
      )
      .eq("id", memberId)
      .eq("organization_id", organizationId)
      .single();

    if (memberError || !member) {
      console.error("Member not found:", memberError);
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    if (member.status !== "pending") {
      return NextResponse.json(
        { error: "This application is no longer pending" },
        { status: 400 },
      );
    }

    let accountNumber = member.virtual_account_number;
    if (!accountNumber) {
      accountNumber = null;
      console.log(
        "[v0] Generated account number during approval:",
        accountNumber,
      );
    }

    const memberName =
      member.full_name || `${member.first_name} ${member.last_name}`;

    const { data: updated, error: updateError } = await supabase
      .from("members")
      .update({
        status: "active",
        approved_at: new Date().toISOString(),
        approved_by: approvedBy || null,
        virtual_account_number: accountNumber,
        virtual_account_bank: member.virtual_account_number ? undefined : null,
        virtual_account_name: memberName,
      })
      .eq("id", memberId)
      .eq("organization_id", organizationId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (updateError) {
      console.error("Error updating member:", updateError);
      return NextResponse.json(
        { error: "Failed to approve member" },
        { status: 500 },
      );
    }

    if (!updated)
      return NextResponse.json(
        { error: "This application is no longer pending." },
        { status: 409 },
      );
    // Create member wallet if not exists
    const { data: existingWallet } = await supabase
      .from("member_wallets")
      .select("id")
      .eq("member_id", memberId)
      .single();

    if (!existingWallet) {
      await supabase.from("member_wallets").insert({
        member_id: memberId,
        organization_id: organizationId,
        balance: 0,
        total_deposits: 0,
        total_withdrawals: 0,
      });
    }

    // Log the approval (with required staff fields)
    try {
      await supabase.from("staff_activity_logs").insert({
        organization_id: organizationId,
        staff_name: approvedBy || "Cooperative Admin",
        staff_role: "admin",
        action: "member_approved",
        action_category: "members",
        target_type: "member",
        target_id: memberId,
        target_name: memberName,
        details: {
          member_email: member.email,
          account_number: accountNumber,
          approved_at: new Date().toISOString(),
        },
      });
    } catch (logError) {
      console.error("Activity log error (non-critical):", logError);
    }

    await sendActivitySMS({
      org: organizationId,
      member: member.id,
      event: "member.approved",
      reference: member.member_id,
    });

    return NextResponse.json({
      success: true,
      message: "Member approved successfully",
      accountNumber: accountNumber,
    });
  } catch (error) {
    console.error("Approval error:", error);
    return NextResponse.json(
      { error: "Failed to approve member" },
      { status: 500 },
    );
  }
}
