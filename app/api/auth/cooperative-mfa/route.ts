import { cooperativeLanding } from "@/lib/cooperative-profile";
import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { cooperativeLoginScope } from "@/lib/cooperative-access";
import { allowAuthRequest } from "@/lib/auth-actions";
import { recordAdminEvent } from "@/lib/console/server";
import { signInDetails } from "@/lib/sign-in-location";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (
      typeof body.factorId !== "string" ||
      !body.factorId ||
      typeof body.code !== "string" ||
      !/^\d{6}$/.test(body.code)
    )
      return NextResponse.json(
        { error: "Enter a six-digit authenticator code" },
        { status: 400 },
      );
    const client = await createClient();
    const {
      data: { user },
      error: userError,
    } = await client.auth.getUser();
    if (userError || !user?.email_confirmed_at)
      return NextResponse.json(
        { error: "Sign in again with your Cooperative ID" },
        { status: 401 },
      );
    const org = await cooperativeLoginScope(client, user);
    if (!org)
      return NextResponse.json(
        { error: "Sign in again with your Cooperative ID" },
        { status: 401 },
      );
    if (!(await allowAuthRequest(`cooperative-mfa:${user.id}`, 10)))
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 },
      );
    const db = createAdminClient();
    const owner = await db
      .from("organization_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("organization_id", org)
      .eq("status", "active")
      .maybeSingle();
    if (owner.error) throw owner.error;
    const staff = owner.data
      ? { data: null, error: null }
      : await db
          .from("cooperative_users")
          .select("id")
          .eq("user_id", user.id)
          .eq("organization_id", org)
          .eq("role", "admin")
          .eq("status", "active")
          .maybeSingle();
    if (staff.error) throw staff.error;
    if (!owner.data && !staff.data)
      return NextResponse.json(
        { error: "Active cooperative administrator required" },
        { status: 403 },
      );
    const actor = {
      userId: user.id,
      email: user.email || "",
      kind: "cooperative" as const,
      organizationId: org,
    };
    const { data: factors, error: factorError } =
      await client.auth.mfa.listFactors();
    if (factorError) throw factorError;
    if (
      !factors.totp.some(
        (f) => f.id === body.factorId && f.status === "verified",
      )
    )
      return NextResponse.json(
        {
          error:
            "Use a verified authenticator for this account. Sign in again if it changed.",
        },
        { status: 403 },
      );
    const { error } = await client.auth.mfa.challengeAndVerify({
      factorId: body.factorId,
      code: body.code,
    });
    if (error) {
      await recordAdminEvent(
        request,
        actor,
        "login.mfa_failed",
        "failure",
        signInDetails(body),
      );
      return NextResponse.json(
        {
          error:
            "Invalid or expired code. Check your device time and try the next code.",
        },
        { status: 401 },
      );
    }
    const { data: assurance, error: assuranceError } =
      await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError || assurance?.currentLevel !== "aal2")
      return NextResponse.json(
        { error: "Verification incomplete. Sign in again." },
        { status: 403 },
      );
    await recordAdminEvent(
      request,
      actor,
      "login.success",
      "success",
      signInDetails(body),
    );
    const { data: organization, error: organizationError } = await db
      .from("organizations")
      .select("subscription_status,subscription_end_date")
      .eq("id", org)
      .single();
    if (organizationError || !organization)
      throw Error("Subscription lookup unavailable");
    return NextResponse.json({ redirectTo: cooperativeLanding(organization) });
  } catch {
    return NextResponse.json(
      { error: "Verification is temporarily unavailable. Please retry." },
      { status: 503 },
    );
  }
}
