import { requestTenant } from "@/lib/tenant-host";
import { guardTurnstile } from "@/lib/turnstile";
import { staffSeatUsage } from "@/lib/staff-seats";
import { NextResponse } from "next/server";
import { decodeJwt } from "jose";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { createStaffSession, clearStaffSession } from "@/lib/staff-auth";
import { staffSubscriptionActive, isStaffRole } from "@/lib/staff-permissions";
import { allowAuthRequest } from "@/lib/auth-actions";
import { normalizeEmail } from "@/lib/auth-input";
import { recordAdminEvent } from "@/lib/console/server";
import { signInDetails } from "@/lib/sign-in-location";

export async function POST(request: Request) {
  try {
    const tenant = await requestTenant(request);
    const body = await request.json();
    const botError = await guardTurnstile(
      request,
      body.turnstileToken,
      "login",
    );
    if (botError) return botError;
    const email = normalizeEmail(body.email);
    const id =
      typeof body.cooperativeId === "string"
        ? body.cooperativeId.trim().toUpperCase()
        : "";
    if (
      !email ||
      !id ||
      id.length > 100 ||
      typeof body.password !== "string" ||
      body.password.length > 200
    )
      return NextResponse.json(
        { error: "Enter your Cooperative ID, staff email and password." },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`staff-login:${id}:${email}`, 10)))
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 },
      );
    await clearStaffSession();
    const db = createAdminClient();
    const { data: org, error: orgError } = await db
      .from("organizations")
      .select(
        "id,name,slug,status,subscription_plan,subscription_status,subscription_end_date",
      )
      .eq("cooperative_id", id)
      .maybeSingle();
    if (orgError) throw orgError;
    const actor = {
      userId: null as string | null,
      email,
      kind: "cooperative" as const,
      organizationId: org?.id || null,
    };
    const fail = async () => {
      await recordAdminEvent(
        request,
        actor,
        "staff.login_failed",
        "failure",
        signInDetails(body),
      );
      return NextResponse.json(
        {
          error:
            "Invalid credentials or staff access is unavailable. Contact your cooperative administrator.",
        },
        { status: 401 },
      );
    };
    if (!org || (tenant && org.id !== tenant.id) || !staffSubscriptionActive(org)) return fail();
    const { data: staff, error: staffError } = await db
      .from("cooperative_users")
      .select(
        "id,user_id,email,full_name,role,status,permissions,is_primary_admin",
      )
      .eq("organization_id", org.id)
      .eq("email", email)
      .maybeSingle();
    if (staffError) throw staffError;
    if (
      !staff?.user_id ||
      staff.status !== "active" ||
      staff.permissions?.retired ||
      staff.is_primary_admin ||
      !isStaffRole(staff.role)
    )
      return fail();
    if (
      !(
        await staffSeatUsage(org.id, org.subscription_plan)
      ).allowedIds.includes(staff.id)
    )
      return fail();
    const native = await createClient();
    const { data, error } = await native.auth.signInWithPassword({
      email,
      password: body.password,
    });
    if (
      error ||
      !data.user?.email_confirmed_at ||
      data.user.id !== staff.user_id
    ) {
      if (data.user) await native.auth.signOut();
      return fail();
    }
    actor.userId = staff.user_id;
    const factor = data.user.factors?.find(
      (f) => f.status === "verified" && f.factor_type === "totp",
    );
    if (data.user.factors?.some((f) => f.status === "verified")) {
      if (!factor) {
        await native.auth.signOut();
        return NextResponse.json(
          { error: "Use your supported authenticator or contact support." },
          { status: 403 },
        );
      }
      if (!body.code)
        return NextResponse.json({
          mfaRequired: true,
          message: "Enter your authenticator code to continue.",
        });
      if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code))
        return NextResponse.json(
          { error: "Enter the six-digit authenticator code." },
          { status: 400 },
        );
      const result = await native.auth.mfa.challengeAndVerify({
        factorId: factor.id,
        code: body.code,
      });
      if (result.error) {
        await recordAdminEvent(
          request,
          actor,
          "staff.mfa_failed",
          "failure",
          signInDetails(body),
        );
        return NextResponse.json(
          { error: "Invalid or expired authenticator code. Try a fresh code." },
          { status: 401 },
        );
      }
    }
    const {
      data: { session },
    } = await native.auth.getSession();
    const nativeSessionId =
      session && decodeJwt(session.access_token).session_id;
    if (typeof nativeSessionId !== "string")
      throw Error("Native session unavailable");
    await createStaffSession({
      staffDbId: staff.id,
      staffUserId: staff.user_id,
      email,
      fullName: staff.full_name,
      role: staff.role,
      organizationId: org.id,
      organizationSlug: org.slug,
      organizationName: org.name,
      nativeSessionId,
      accessVersion: staff.permissions?.session_version || "",
    });
    await db
      .from("cooperative_users")
      .update({ last_login: new Date().toISOString() })
      .eq("id", staff.id)
      .eq("organization_id", org.id);
    await recordAdminEvent(request, actor, "staff.login_success", "success", {
      ...signInDetails(body),
      staffId: staff.id,
      role: staff.role,
    });
    return NextResponse.json({
      success: true,
      redirectUrl: "/staff/dashboard",
    });
  } catch {
    return NextResponse.json(
      { error: "Staff sign-in is temporarily unavailable. Please retry." },
      { status: 503 },
    );
  }
}
