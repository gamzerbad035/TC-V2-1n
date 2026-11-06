import { sendActivitySMS } from "@/lib/activity-sms";
import { randomInt } from "node:crypto";
import { staffOwner } from "@/lib/staff-owner";
import { recordAdminEvent } from "@/lib/console/server";
import { sendMemberAction } from "@/lib/auth-actions";
import { generateMemberPassword } from "@/lib/member-onboarding";
import { normalizeEmail } from "@/lib/auth-input";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import bcrypt from "bcryptjs";

// Generate a unique member ID
async function generateUniqueMemberId(
  supabase: ReturnType<typeof createAdminClient>,
): Promise<string> {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Removed confusing chars: I, O, 0, 1
  let attempts = 0;
  const maxAttempts = 10;

  while (attempts < maxAttempts) {
    let memberId = "MEM";
    for (let i = 0; i < 6; i++) {
      memberId += chars.charAt(randomInt(chars.length));
    }

    // Check if this member ID already exists
    const { data: existing, error } = await supabase
      .from("members")
      .select("id")
      .eq("member_id", memberId)
      .maybeSingle();

    if (error) throw Error("Member ID lookup unavailable");
    if (!existing) {
      return memberId;
    }
    attempts++;
  }

  throw Error("A unique member ID could not be allocated. Please retry.");
}

// Generate a 10-digit numeric account number

export async function POST(request: NextRequest) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative owner access required" },
        { status: 403 },
      );
    const adminClient = createAdminClient();

    const {
      organizationId,
      firstName,
      lastName,
      email,
      phone,
      address,
      customFields,
    } = await request.json();

    if (
      !organizationId ||
      typeof firstName !== "string" ||
      !firstName.trim() ||
      firstName.trim().length > 80 ||
      typeof lastName !== "string" ||
      !lastName.trim() ||
      lastName.trim().length > 80 ||
      !normalizeEmail(email) ||
      typeof phone !== "string" ||
      !/^\+?[0-9 ()-]{10,30}$/.test(phone) ||
      phone.replace(/\D/g, "").length < 10 ||
      phone.replace(/\D/g, "").length > 15 ||
      (address !== undefined &&
        (typeof address !== "string" || address.length > 1000))
    ) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    if (organizationId !== actor.organizationId) {
      return NextResponse.json(
        { error: "Unauthorized: Organization mismatch" },
        { status: 403 },
      );
    }

    // Verify organization exists and is active
    const { data: org, error: orgError } = await adminClient
      .from("organizations")
      .select("id, name, cooperative_id, status")
      .eq("id", organizationId)
      .maybeSingle();

    if (orgError)
      return NextResponse.json(
        {
          error:
            "Cooperative details are temporarily unavailable. Please retry.",
        },
        { status: 503 },
      );
    if (!org) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 },
      );
    }

    if (org.status !== "active" && org.status !== "approved") {
      return NextResponse.json(
        { error: "Organization is not active" },
        { status: 400 },
      );
    }

    // Check if email already exists in this organization
    const { data: existingMember, error: duplicateError } = await adminClient
      .from("members")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("email", normalizeEmail(email))
      .maybeSingle();

    if (duplicateError)
      return NextResponse.json(
        {
          error: "Membership lookup is temporarily unavailable. Please retry.",
        },
        { status: 503 },
      );
    if (existingMember) {
      return NextResponse.json(
        { error: "This email is already registered" },
        { status: 400 },
      );
    }

    // Hash password
    const passwordHash = await bcrypt.hash(generateMemberPassword(), 12);

    const memberId = await generateUniqueMemberId(adminClient);
    const { data: member, error: memberError } = await adminClient
      .from("members")
      .insert({
        organization_id: organizationId,
        member_id: memberId,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        full_name: `${firstName.trim()} ${lastName.trim()}`,
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        address: address || null,
        password_hash: passwordHash,
        password_changed: false,
        status: "active",
        approved_at: new Date().toISOString(),
        approved_by: actor.userId,
        email_verified: false,
        custom_data:
          customFields && typeof customFields === "object" ? customFields : {},
      })
      .select()
      .single();
    if (memberError || !member)
      return NextResponse.json(
        { error: "Unable to create member" },
        { status: 400 },
      );
    let verificationEmailSent = false;
    let emailMessageId: string | null = null;
    try {
      const delivery = await sendMemberAction(member, "reset", {
        cooperativeName: org.name,
        memberId: member.member_id,
      });
      verificationEmailSent = true;
      emailMessageId = delivery?.messageId || null;
    } catch {
      console.error("Member verification email could not be delivered");
    }

    await sendActivitySMS({
      org: organizationId,
      member: member.id,
      event: "member.created",
      reference: member.member_id,
    });

    // Create wallet for member
    const { error: walletError } = await adminClient
      .from("member_wallets")
      .insert({
        member_id: member.id,
        organization_id: organizationId,
        balance: 0,
        total_deposits: 0,
        total_withdrawals: 0,
      });

    await recordAdminEvent(request, actor, "member.created", "success", {
      member_id: member.id,
      verification_email_sent: verificationEmailSent,
      email_message_id: emailMessageId,
      wallet_ready: !walletError,
    });
    return NextResponse.json({
      success: true,
      walletReady: !walletError,
      verificationEmailSent,
      memberId: member.member_id,
      message: "Member created successfully",
    });
  } catch (error) {
    console.error("Member creation unavailable", {
      code:
        error && typeof error === "object" && "code" in error
          ? String(error.code)
          : "UNKNOWN",
    });
    return NextResponse.json(
      { error: "An error occurred during member creation" },
      { status: 500 },
    );
  }
}
