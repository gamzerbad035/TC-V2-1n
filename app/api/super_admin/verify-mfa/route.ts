import { administrativeAttempt } from "@/lib/administrative-attempt";
import { requirePlatformHost } from "@/lib/tenant-host";
import { signInDetails } from "@/lib/sign-in-location";
import { recordAdminEvent } from "@/lib/console/server";
import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { createSuperAdminSession } from "@/lib/super-admin-auth";
import { allowAuthRequest } from "@/lib/auth-actions";
export async function POST(request: Request) {
  let attempt: ReturnType<typeof administrativeAttempt> | undefined;
  try {
    await requirePlatformHost(request);
    const body = await request.json();
    const { factorId, code } = body;
    const loginDetails = signInDetails(body);
    if (
      typeof factorId !== "string" ||
      !factorId ||
      typeof code !== "string" ||
      !/^\d{6}$/.test(code)
    )
      return NextResponse.json(
        { error: "Enter a six-digit authenticator code" },
        { status: 400 },
      );
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Sign in again" }, { status: 401 });
    if (!(await allowAuthRequest(`mfa:${user.id}`, 10)))
      return NextResponse.json(
        { error: "Too many attempts. Sign in again later." },
        { status: 429 },
      );
    const { data: owner } = await createAdminClient()
      .from("super_admins")
      .select("id, email, full_name, role")
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle();
    if (!owner)
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    attempt = administrativeAttempt(user.email);
    const blocked = await attempt.run("begin");
    if (blocked) return blocked;
    // Setup can take longer than a challenge's lifetime. Create a new challenge
    // at submission time, including on retries, rather than trusting a stale ID.
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code,
    });
    if (error) {
      const locked =
        error.code === "mfa_verification_failed" ||
        error.code === "otp_expired" ||
        (!error.code &&
          error.status === 400 &&
          /invalid.*code/i.test(error.message))
          ? await attempt.run("failure")
          : null;
      await recordAdminEvent(
        request,
        {
          userId: user.id,
          email: user.email || "",
          kind: "platform",
          organizationId: null,
        },
        "login.mfa_failed",
        "failure",
        loginDetails,
      );
      return (
        locked ??
        NextResponse.json(
          {
            error:
              error.code === "mfa_factor_not_found"
                ? "This authenticator setup is no longer available. Sign in again and scan the new QR code."
                : "Code could not be verified. Use the latest code from your authenticator and check that your phone's time is set automatically.",
          },
          { status: 401 },
        )
      );
    }
    const { data: assurance } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance?.currentLevel !== "aal2")
      return NextResponse.json(
        { error: "Verification incomplete" },
        { status: 403 },
      );
    const locked = await attempt.run("success");
    if (locked) return locked;
    await createSuperAdminSession({
      superAdminId: owner.id,
      userId: user.id,
      email: owner.email,
      fullName: owner.full_name,
      role: owner.role,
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
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Verification failed" }, { status: 503 });
  } finally {
    await attempt?.release();
  }
}
