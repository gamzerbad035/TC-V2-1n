import { requestTenant } from "@/lib/tenant-host";
import { guardTurnstile } from "@/lib/turnstile";
import { cooperativeLanding } from "@/lib/cooperative-profile";
import { signInDetails } from "@/lib/sign-in-location";
import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import {
  issueCooperativeLogin,
  cooperativeMfaSatisfied,
} from "@/lib/cooperative-access";
import { recordAdminEvent } from "@/lib/console/server";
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
    const loginDetails = signInDetails(body);
    const id =
      typeof body.cooperativeId === "string"
        ? body.cooperativeId.trim().toUpperCase()
        : "";
    if (
      !/^[A-Z0-9-]{3,100}$/.test(id) ||
      typeof body.password !== "string" ||
      !body.password ||
      body.password.length > 1024
    )
      return NextResponse.json(
        { error: "Enter your Cooperative ID and password" },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`cooperative-login:${id}`, 10)))
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 },
      );
    const db = createAdminClient();
    const { data: org, error: orgError } = await db
      .from("organizations")
      .select("id,name,status,subscription_status,subscription_end_date")
      .eq("cooperative_id", id)
      .maybeSingle();
    if (orgError) throw orgError;
    if (tenant && org?.id !== tenant.id) return NextResponse.json({error:"Invalid Cooperative ID or password"},{status:401});
    const { data: owners, error: ownerError } = org
      ? await db
          .from("organization_admins")
          .select("user_id,is_primary,created_at")
          .eq("organization_id", org.id)
          .eq("status", "active")
          .order("is_primary", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: true })
          .limit(2)
      : { data: [], error: null };
    if (ownerError) throw ownerError;
    // Prefer one designated primary; legacy cooperatives with exactly one active owner
    // continue to work. Ambiguous ownership needs support rather than guessing a user.
    const primary = owners?.filter((a) => a.is_primary);
    const owner =
      primary?.length === 1
        ? primary[0]
        : owners?.length === 1
          ? owners[0]
          : null;
    const { data: admin } = owner?.user_id
      ? await db.auth.admin.getUserById(owner.user_id)
      : { data: null };
    const s = await createClient();
    const { data, error } = await s.auth.signInWithPassword({
      email: admin?.user?.email || "unknown-cooperative@example.invalid",
      password: body.password,
    });
    if (
      error ||
      !data.user ||
      !org ||
      !owner ||
      data.user.id !== owner.user_id
    ) {
      if (data.user) await s.auth.signOut();
      await recordAdminEvent(
        request,
        {
          userId: null,
          email: "",
          kind: "cooperative",
          organizationId: org?.id || null,
        },
        "cooperative.login_failed",
        "failure",
        loginDetails,
      );
      return NextResponse.json(
        { error: "Invalid Cooperative ID or password" },
        { status: 401 },
      );
    }
    if (
      !data.user.email_confirmed_at ||
      !["active", "approved"].includes(org.status)
    ) {
      await s.auth.signOut();
      return NextResponse.json(
        {
          error: !data.user.email_confirmed_at
            ? "Verify your administrator email before signing in."
            : "Your cooperative is awaiting background approval or is inactive. Check your registration status or contact support.",
          ...(org.status === "pending"
            ? {
                code: "APPLICATION_PENDING",
                statusUrl: "/auth/registration-status",
              }
            : {}),
        },
        { status: 403 },
      );
    }
    await issueCooperativeLogin(
      data.user.id,
      org.id,
      data.session!.access_token,
    );
    const ready = await cooperativeMfaSatisfied(s, data.user);
    await recordAdminEvent(
      request,
      {
        userId: data.user.id,
        email: data.user.email || "",
        kind: "cooperative",
        organizationId: org.id,
      },
      ready ? "login.success" : "login.password_verified",
      ready ? "success" : "info",
      loginDetails,
    );
    return NextResponse.json({
      redirectTo: ready ? cooperativeLanding(org) : "/auth/mfa",
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to sign in. Try again later." },
      { status: 503 },
    );
  }
}
