import { signInDetails } from "@/lib/sign-in-location";
import {
  validCooperativeLogin,
  cooperativeMfaSatisfied,
} from "@/lib/cooperative-access";
import { recordAdminEvent } from "@/lib/console/server";
import { createSuperAdminSession } from "@/lib/super-admin-auth";
import { createStaffSession } from "@/lib/staff-auth";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";

/**
 * POST /api/auth/resolve-role
 *
 * Called immediately after a successful Supabase signInWithPassword().
 * Uses the service-role admin client (bypasses RLS entirely) to look up
 * the user's role across super_admins, organization_admins, and
 * cooperative_users — then returns the appropriate redirect target and
 * any status information needed to show pending/rejected states.
 *
 * This fixes the "No account found" error caused by RLS policies blocking
 * client-side queries on those tables right after signInWithPassword.
 */
export async function POST(request: NextRequest) {
  try {
    const loginDetails = signInDetails(await request.json().catch(() => ({})));
    // Verify the caller has a valid Supabase session
    const supabase = await createClient();
    const {
      data: { user },
      error: sessionError,
    } = await supabase.auth.getUser();

    console.log("[v0] resolve-role: Session check", {
      userId: user?.id,
      error: sessionError?.message,
    });

    if (sessionError || !user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    if (!user.email_confirmed_at) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "Verify your email before signing in" },
        { status: 403 },
      );
    }
    const userId = user.id;

    // Use the admin client (service role) to bypass RLS on all role tables
    const adminClient = createAdminClient();

    // ── 1. Check super_admins ──────────────────────────────────────────────
    const { data: superAdmin, error: superAdminError } = await adminClient
      .from("super_admins")
      .select("id, role, status, full_name, email")
      .eq("user_id", userId)
      .maybeSingle();

    console.log("[v0] resolve-role: Super admin lookup", {
      found: !!superAdmin,
      error: superAdminError?.message,
      status: superAdmin?.status,
    });

    if (superAdmin) {
      if (superAdmin.status !== "active") {
        console.log(
          "[v0] resolve-role: Super admin inactive, status:",
          superAdmin.status,
        );
        return NextResponse.json(
          {
            type: "inactive",
            message: `Your super admin account is ${superAdmin.status}. Contact the system administrator.`,
          },
          { status: 403 },
        );
      }
      {
        // Platform administrators must complete native MFA.
        const { data: assurance } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assurance?.currentLevel !== "aal2")
          return NextResponse.json({ redirectTo: "/auth/super_admin/login" });
      }
      await createSuperAdminSession({
        superAdminId: superAdmin.id,
        userId: user.id,
        email: superAdmin.email,
        fullName: superAdmin.full_name,
        role: superAdmin.role,
      });
      await recordAdminEvent(
        request,
        {
          userId: user.id,
          email: user.email || "",
          kind: "platform",
          organizationId: null,
        },
        "login.success",
        "success",
        loginDetails,
      );
      return NextResponse.json({
        type: "super_admin",
        redirectTo: "/auth/super_admin",
        name: superAdmin.full_name,
        role: superAdmin.role,
      });
    }

    // ── 2. Check organization_admins (cooperative admins) ─────────────────
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("id, organization_id, role, status, email, full_name")
      .eq("user_id", userId)
      .maybeSingle();

    if (orgAdmin && orgAdmin.status === "active") {
      if (
        !(await validCooperativeLogin(supabase, user, orgAdmin.organization_id))
      )
        return NextResponse.json(
          { error: "Sign in with your Cooperative ID" },
          { status: 403 },
        );
      if (!(await cooperativeMfaSatisfied(supabase, user)))
        return NextResponse.json({ redirectTo: "/auth/mfa" });
      const { data: org } = await adminClient
        .from("organizations")
        .select(
          "id, name, status, rejection_reason, subscription_plan, subscription_status",
        )
        .eq("id", orgAdmin.organization_id)
        .maybeSingle();

      if (!org) {
        return NextResponse.json(
          { error: "Organization not found. Contact support." },
          { status: 404 },
        );
      }

      if (org.status === "pending") {
        // Sign out — they shouldn't stay authenticated in a pending state
        await supabase.auth.signOut();
        return NextResponse.json(
          {
            type: "pending",
            message:
              "Your cooperative registration is pending approval by TrustCoop admin.",
          },
          { status: 403 },
        );
      }

      if (org.status === "rejected") {
        await supabase.auth.signOut();
        return NextResponse.json(
          {
            type: "rejected",
            message: "Your cooperative registration was rejected.",
            reason:
              org.rejection_reason ||
              "Please contact support@trustcoopapp.com for more information.",
          },
          { status: 403 },
        );
      }

      if (org.status === "suspended") {
        await supabase.auth.signOut();
        return NextResponse.json(
          {
            type: "suspended",
            message:
              "Your cooperative account has been suspended. Contact TrustCoop support.",
          },
          { status: 403 },
        );
      }

      await recordAdminEvent(
        request,
        {
          userId: user.id,
          email: user.email || "",
          kind: "cooperative",
          organizationId: orgAdmin.organization_id,
        },
        "login.success",
        "success",
        loginDetails,
      );
      // Active or approved — allow in
      return NextResponse.json({
        type: "org_admin",
        redirectTo: "/auth/cooperative",
        name: orgAdmin.full_name,
        orgName: org.name,
        orgId: orgAdmin.organization_id,
        role: orgAdmin.role,
      });
    }

    // ── 3. Check cooperative_users (staff: loan officers, auditors) ────────
    const { data: coopUser } = await adminClient
      .from("cooperative_users")
      .select("id, organization_id, role, email, full_name, status")
      .eq("user_id", userId)
      .maybeSingle();

    if (coopUser) {
      if (coopUser.role === "admin")
        return NextResponse.json(
          { error: "Sign in with your Cooperative ID" },
          { status: 403 },
        );
      if (coopUser.status && coopUser.status !== "active") {
        await supabase.auth.signOut();
        return NextResponse.json(
          {
            type: "inactive",
            message: `Your staff account is ${coopUser.status}. Contact your administrator.`,
          },
          { status: 403 },
        );
      }

      const { data: org } = await adminClient
        .from("organizations")
        .select("id, name, slug, status")
        .eq("id", coopUser.organization_id)
        .maybeSingle();

      if (!org || (org.status !== "active" && org.status !== "approved")) {
        await supabase.auth.signOut();
        return NextResponse.json(
          {
            type: "org_inactive",
            message:
              "Your organization is not currently active. Contact your administrator.",
          },
          { status: 403 },
        );
      }

      if (coopUser.role === "admin")
        await recordAdminEvent(
          request,
          {
            userId: user.id,
            email: user.email || "",
            kind: "cooperative",
            organizationId: org.id,
          },
          "login.success",
          "success",
          loginDetails,
        );
      await createStaffSession({
        staffDbId: coopUser.id,
        staffUserId: user.id,
        email: coopUser.email,
        fullName: coopUser.full_name,
        role: coopUser.role,
        organizationId: org.id,
        organizationSlug: org.slug,
        organizationName: org.name,
      });
      return NextResponse.json({
        type: "coop_user",
        redirectTo:
          coopUser.role === "admin" ? "/auth/cooperative" : "/staff/dashboard",
        name: coopUser.full_name,
        orgName: org.name,
        orgId: coopUser.organization_id,
        role: coopUser.role,
      });
    }

    // ── 4. No role found ───────────────────────────────────────────────────
    // Sign out immediately — we don't want orphaned auth sessions
    await supabase.auth.signOut();
    return NextResponse.json(
      {
        error:
          "No account found. Please register or contact your administrator.",
      },
      { status: 404 },
    );
  } catch (error) {
    console.error("[v0] resolve-role error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
