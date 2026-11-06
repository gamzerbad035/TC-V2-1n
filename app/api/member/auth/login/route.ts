import { requestTenant } from "@/lib/tenant-host";
import { guardTurnstile } from "@/lib/turnstile";
import { recordAdminEvent } from "@/lib/console/server";
import { signInDetails } from "@/lib/sign-in-location";
import { allowAuthRequest } from "@/lib/auth-actions";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { createMemberSession } from "@/lib/member-auth";
import bcrypt from "bcryptjs";

export async function POST(request: NextRequest) {
  try {
    const tenant = await requestTenant(request);
    const body = await request.json();
    const botError = await guardTurnstile(
      request,
      body.turnstileToken,
      "login",
    );
    if (botError) return botError;
    const { email, memberId, password, loginMethod, cooperativeId } = body;
    const loginDetails = signInDetails(body);

    // Validate required fields
    if (!password) {
      return NextResponse.json(
        { error: "Password is required" },
        { status: 400 },
      );
    }

    // Validate login credentials based on method
    const isEmailLogin = loginMethod === "email" || (!loginMethod && email);
    const isMemberIdLogin =
      loginMethod === "memberId" || (!loginMethod && memberId && !email);

    if (isEmailLogin && !email) {
      return NextResponse.json(
        { error: "Email address is required" },
        { status: 400 },
      );
    }

    if (isMemberIdLogin && !memberId) {
      return NextResponse.json(
        { error: "Member ID is required" },
        { status: 400 },
      );
    }

    if (typeof password !== "string" || password.length > 72)
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 400 },
      );
    if (
      !(await allowAuthRequest(
        `member-login:${String(email || memberId)
          .trim()
          .toLowerCase()}`,
        10,
      ))
    )
      return NextResponse.json(
        { error: "Too many attempts. Try again in 15 minutes." },
        { status: 429 },
      );
    const supabase = createAdminClient();

    // Find member based on login method (search across all organizations)
    let member = null;
    let memberError = null;

    if (isEmailLogin) {
      let query = supabase
        .from("members")
        .select(
          "*, organizations!inner(id, name, cooperative_id, slug, status, subscription_status)",
        )
        .eq("email", email.trim().toLowerCase());
      if (tenant) query = query.eq("organization_id", tenant.id);
      if (typeof cooperativeId === "string" && cooperativeId.trim()) {
        const { data: org } = await supabase
          .from("organizations")
          .select("id")
          .eq("cooperative_id", cooperativeId.trim().toUpperCase())
          .maybeSingle();
        if (!org)
          return NextResponse.json(
            { error: "Invalid credentials" },
            { status: 401 },
          );
        query = query.eq("organization_id", org.id);
      }
      const matches = await query.limit(2);
      if ((matches.data?.length || 0) > 1)
        return NextResponse.json(
          {
            error:
              "This email belongs to multiple memberships. Sign in with your Member ID.",
          },
          { status: 400 },
        );
      const result = { data: matches.data?.[0], error: matches.error };

      member = result.data;
      memberError = result.error;
    } else if (isMemberIdLogin) {
      let query = supabase
        .from("members")
        .select(
          "*, organizations!inner(id, name, cooperative_id, slug, status, subscription_status)",
        )
        .eq("member_id", memberId.trim().toUpperCase());
      if (tenant) query = query.eq("organization_id", tenant.id);
      const result = await query.maybeSingle();

      member = result.data;
      memberError = result.error;
    }

    if (memberError)
      return NextResponse.json(
        { error: "Member sign-in is temporarily unavailable. Please retry." },
        { status: 503 },
      );
    if (!member) {
      const identifier = isEmailLogin ? "email address" : "Member ID";
      return NextResponse.json(
        {
          error: `No account found with this ${identifier}. Please verify your credentials or contact your cooperative administrator.`,
        },
        { status: 401 },
      );
    }

    const recordLogin = (
      event: string,
      outcome: "success" | "failure",
      reason?: string,
    ) =>
      recordAdminEvent(
        request,
        {
          userId: null,
          email: member.email || "",
          kind: "cooperative",
          organizationId: member.organization_id,
        },
        event,
        outcome,
        {
          ...loginDetails,
          actor_type: "member",
          member_id: member.id,
          ...(reason ? { reason } : {}),
        },
      );

    // Extract organization from joined data
    const organization = member.organizations;

    if (!organization) {
      return NextResponse.json(
        {
          error: "Your cooperative could not be found. Please contact support.",
        },
        { status: 401 },
      );
    }

    if (
      organization.status !== "active" &&
      organization.status !== "approved"
    ) {
      return NextResponse.json(
        {
          error:
            "Your cooperative account is not active. Please contact your administrator.",
        },
        { status: 401 },
      );
    }

    // Check if account is locked
    if (member.locked_until && new Date(member.locked_until) > new Date()) {
      const unlockTime = new Date(member.locked_until);
      const minutesRemaining = Math.ceil(
        (unlockTime.getTime() - Date.now()) / 60000,
      );
      return NextResponse.json(
        {
          error: `Account is temporarily locked. Please try again in ${minutesRemaining} minute${minutesRemaining > 1 ? "s" : ""}.`,
        },
        { status: 423 },
      );
    }

    // Validate password
    let passwordValid = false;

    if (member.temporary_password && !member.password_changed) {
      // Check temporary password for newly added members
      passwordValid = password === member.temporary_password;
    } else if (member.password_hash) {
      // Check hashed password for registered members
      passwordValid = await bcrypt.compare(password, member.password_hash);
    }

    if (!passwordValid) {
      await recordLogin("member.login_failed", "failure", "invalid_password");
      // Increment login attempts
      const newAttempts = (member.login_attempts || 0) + 1;
      const updates: Record<string, unknown> = { login_attempts: newAttempts };

      // Lock account after 5 failed attempts
      if (newAttempts >= 5) {
        updates.locked_until = new Date(
          Date.now() + 30 * 60 * 1000,
        ).toISOString(); // 30 minutes
      }

      await supabase.from("members").update(updates).eq("id", member.id);

      const remainingAttempts = Math.max(0, 5 - newAttempts);
      if (remainingAttempts > 0) {
        return NextResponse.json(
          {
            error: `Incorrect password. ${remainingAttempts} attempt${remainingAttempts > 1 ? "s" : ""} remaining.`,
          },
          { status: 401 },
        );
      } else {
        return NextResponse.json(
          {
            error:
              "Account has been locked due to too many failed attempts. Please try again in 30 minutes.",
          },
          { status: 423 },
        );
      }
    }

    // Check member status
    if (member.status !== "active" && member.status !== "approved") {
      return NextResponse.json(
        {
          error: `Your membership is currently ${member.status}. Please contact your cooperative administrator.`,
        },
        { status: 401 },
      );
    }

    if (!member.email_verified)
      return NextResponse.json(
        {
          error:
            "Please verify your email before signing in. Request a new verification link below.",
          code: "EMAIL_UNVERIFIED",
        },
        { status: 403 },
      );
    // Create session
    const session = await createMemberSession({
      memberId: member.id, // Database UUID
      memberPublicId: member.member_id, // Public member ID (e.g., "MEM123ABC")
      organizationId: organization.id,
      organizationName: organization.name,
      cooperativeId: organization.cooperative_id,
      email: member.email,
      fullName:
        member.full_name ||
        `${member.first_name || ""} ${member.last_name || ""}`.trim(),
      status: member.status,
      authVersion: member.auth_version || 0,
    });

    await recordLogin("member.login_success", "success");

    // Reset login attempts and update last login
    await supabase
      .from("members")
      .update({
        login_attempts: 0,
        locked_until: null,
        last_login: new Date().toISOString(),
      })
      .eq("id", member.id);

    // Determine redirect and required actions
    const isCooperativeAdded =
      member.temporary_password && !member.password_changed;
    const requireProfileCompletion = !member.address || !member.date_of_birth;

    let redirectUrl = "/member/dashboard";
    let requirePasswordChange = false;

    if (isCooperativeAdded) {
      requirePasswordChange = true;
      redirectUrl = "/member/change-password";
    } else if (requireProfileCompletion) {
      redirectUrl = "/member/complete-profile";
    }

    return NextResponse.json({
      success: true,
      requirePasswordChange,
      requireProfileCompletion: !isCooperativeAdded && requireProfileCompletion,
      memberId: member.id,
      redirectUrl,
      member: {
        id: member.id,
        member_id: member.member_id,
        full_name: member.full_name,
        email: member.email,
      },
      organization: {
        id: organization.id,
        name: organization.name,
      },
    });
  } catch (error) {
    console.error("[Member Login] Unexpected error:", error);
    return NextResponse.json(
      {
        error: "An error occurred during login. Please try again.",
      },
      { status: 500 },
    );
  }
}
