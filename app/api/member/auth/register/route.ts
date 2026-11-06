import { requestTenant } from "@/lib/tenant-host";
import { guardTurnstile } from "@/lib/turnstile";
import { allowAuthRequest, sendMemberAction } from "@/lib/auth-actions";
import { normalizeEmail, validPassword } from "@/lib/auth-input";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import bcrypt from "bcryptjs";
import { sendActivitySMS } from "@/lib/activity-sms";
import { sendEmail, emailTemplates } from "@/lib/email";

// Generate a unique member ID with format: MEM + 6 alphanumeric characters
async function generateUniqueMemberId(
  supabase: ReturnType<typeof createAdminClient>,
): Promise<string> {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Removed confusing chars: I, O, 0, 1
  let attempts = 0;
  const maxAttempts = 10;

  while (attempts < maxAttempts) {
    let memberId = "MEM";
    for (let i = 0; i < 6; i++) {
      memberId += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    // Check if this member ID already exists
    const { data: existing } = await supabase
      .from("members")
      .select("id")
      .eq("member_id", memberId)
      .maybeSingle();

    if (!existing) {
      return memberId;
    }
    attempts++;
  }

  // Fallback: use timestamp-based ID
  const timestamp = Date.now().toString(36).toUpperCase();
  return `MEM${timestamp}`.slice(0, 9);
}

// Generate a 10-digit numeric account number

export async function POST(request: NextRequest) {
  try {
    const tenant = await requestTenant(request);
    const body = await request.json();
    const botError = await guardTurnstile(
      request,
      body.turnstileToken,
      "signup",
    );
    if (botError) return botError;
    const {
      organizationId,
      registrationId,
      firstName,
      lastName,
      phone,
      password,
    } = body;
    const email = normalizeEmail(body.email);
    if (tenant && organizationId !== tenant.id) return NextResponse.json({error:"Use the registration link from this cooperative."},{status:403});

    if (
      !organizationId ||
      !firstName ||
      !lastName ||
      !email ||
      !phone ||
      !password
    ) {
      return NextResponse.json(
        { error: "All fields are required" },
        { status: 400 },
      );
    }

    if (!validPassword(password)) {
      return NextResponse.json(
        {
          error:
            "Use 8–72 characters with uppercase, lowercase, a number and a symbol",
        },
        { status: 400 },
      );
    }

    if (
      ![firstName, lastName, phone, registrationId].every(
        (v) => typeof v === "string" && v.trim().length > 0 && v.length < 200,
      )
    )
      return NextResponse.json(
        { error: "Invalid registration details" },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`member-register:${email}`, 3)))
      return NextResponse.json(
        { error: "Too many registration attempts. Try again later." },
        { status: 429 },
      );
    const supabase = createAdminClient();

    // Verify organization exists and is active
    const { data: org } = await supabase
      .from("organizations")
      .select(
        "id, name, cooperative_id, member_registration_id, subscription_status, subscription_end_date, status, phone, email, notification_email, notification_phone, email_alerts_enabled, sms_alerts_enabled",
      )
      .eq("id", organizationId)
      .maybeSingle();

    if (!org) {
      return NextResponse.json(
        { error: "Invalid cooperative. Please use a valid registration link." },
        { status: 400 },
      );
    }

    if (org.status !== "active" && org.status !== "approved") {
      return NextResponse.json(
        { error: "This cooperative is not currently accepting new members." },
        { status: 400 },
      );
    }

    if (
      org.member_registration_id !== registrationId.trim().toUpperCase() ||
      !["active", "trial"].includes(org.subscription_status) ||
      !org.subscription_end_date ||
      !Number.isFinite(Date.parse(org.subscription_end_date)) ||
      Date.parse(org.subscription_end_date) <= Date.now()
    )
      return NextResponse.json(
        { error: "Invalid registration link or inactive subscription" },
        { status: 403 },
      );
    // Check if email already exists in this cooperative
    const { data: existingMember } = await supabase
      .from("members")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("email", email.toLowerCase())
      .maybeSingle();

    if (existingMember) {
      return NextResponse.json(
        { error: "This email is already registered with this cooperative." },
        { status: 400 },
      );
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Generate unique member ID
    const memberId = await generateUniqueMemberId(supabase);

    // Create member with account number already assigned
    const { data: member, error: memberError } = await supabase
      .from("members")
      .insert({
        organization_id: organizationId,
        member_id: memberId,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        full_name: `${firstName.trim()} ${lastName.trim()}`,
        email: email.toLowerCase().trim(),
        phone: phone.trim(),
        password_hash: passwordHash,
        password_changed: true,
        email_verified: false,
        status: "pending",
        join_date: new Date().toISOString(),
      })
      .select()
      .single();

    if (
      memberError?.code === "P0001" &&
      memberError.message?.includes("free trial includes")
    )
      return NextResponse.json(
        { error: memberError.message, upgradeRequired: true },
        { status: 403 },
      );
    if (memberError) {
      return NextResponse.json(
        { error: "Failed to create account. Please try again." },
        { status: 500 },
      );
    }

    // Create wallet for member
    await supabase.from("member_wallets").insert({
      member_id: member.id,
      organization_id: organizationId,
      balance: 0,
      total_deposits: 0,
      total_withdrawals: 0,
    });

    // Create notification for admins
    await supabase.from("notifications").insert({
      organization_id: organizationId,
      notification_type: "new_member_registration",
      title: "New Member Registration",
      message: `${firstName} ${lastName} (${email}) has registered and is awaiting approval.`,
      is_read: false,
      related_entity_type: "member",
      related_entity_id: member.id,
    });

    const memberFullName = `${firstName} ${lastName}`;

    let verificationEmailSent = false;
    try {
      await sendMemberAction(member, "verify");
      verificationEmailSent = true;
    } catch {
      console.error("Member verification email could not be delivered");
    }

    await sendActivitySMS({
      org: organizationId,
      member: member.id,
      event: "member.registered",
      reference: memberId,
    });
    await sendActivitySMS({
      org: organizationId,
      event: "member.registration_review",
      reference: memberId,
    });

    // Notify cooperative via email if enabled
    if (org.email_alerts_enabled !== false) {
      const notifyEmail = org.notification_email || org.email;
      if (notifyEmail) {
        try {
          const emailContent = emailTemplates.newMemberRegistration({
            cooperativeName: org.name,
            memberName: memberFullName,
            memberEmail: email,
            memberId: memberId,
            memberPhone: phone,
          });
          await sendEmail({
            to: notifyEmail,
            subject: emailContent.subject,
            html: emailContent.html,
          });
        } catch {
          // Non-fatal
        }
      }
    }

    // Also notify all admins
    const { data: admins } = await supabase
      .from("organization_admins")
      .select("phone, email, full_name")
      .eq("organization_id", organizationId);

    if (admins && admins.length > 0) {
      for (const admin of admins) {
        if (admin.email && org.email_alerts_enabled !== false) {
          try {
            const emailContent = emailTemplates.newMemberRegistration({
              cooperativeName: org.name,
              memberName: memberFullName,
              memberEmail: email,
              memberId: memberId,
              memberPhone: phone,
            });
            await sendEmail({
              to: admin.email,
              subject: emailContent.subject,
              html: emailContent.html,
            });
          } catch {
            // Non-fatal
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      verificationEmailSent,
      memberId: member.member_id,
      message: verificationEmailSent
        ? "Verify your email, then wait for admin approval."
        : "Account created, but email delivery failed. Request a new verification link using your Member ID.",
    });
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "An error occurred during registration" },
      { status: 500 },
    );
  }
}
