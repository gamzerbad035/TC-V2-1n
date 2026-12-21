import { totpEnrollment } from "@/lib/totp-enrollment";
import { administrativeAttempt } from "@/lib/administrative-attempt";
import { requirePlatformHost } from "@/lib/tenant-host";
import { guardTurnstile } from "@/lib/turnstile";
import { signInDetails } from "@/lib/sign-in-location";
import { recordAdminEvent } from "@/lib/console/server";
import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { normalizeEmail } from "@/lib/auth-input";
export async function POST(request: Request) {
  let attempt: ReturnType<typeof administrativeAttempt> | undefined;
  try {
    await requirePlatformHost(request);
    const body = await request.json();
    const botError = await guardTurnstile(
      request,
      body.turnstileToken,
      "login",
    );
    if (botError) return botError;
    const loginDetails = signInDetails(body);
    const email = normalizeEmail(body.email);
    if (!email || typeof body.password !== "string")
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`super-login:${email}`, 10)))
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 },
      );
    attempt = administrativeAttempt(email);
    const blocked = await attempt.run("begin");
    if (blocked) return blocked;
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: body.password,
    });
    if (error || !data.user) {
      if (
        error?.code !== "invalid_credentials" &&
        !(
          error?.status === 400 &&
          /invalid login credentials/i.test(error.message)
        )
      ) {
        throw Error("Authentication provider unavailable");
      }
      const locked = await attempt.run("failure");
      await recordAdminEvent(
        request,
        null,
        "login.password_failed",
        "failure",
        loginDetails,
      );
      return (
        locked ??
        NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
      );
    }
    const { data: owner } = await createAdminClient()
      .from("super_admins")
      .select("id, email, full_name, role")
      .eq("user_id", data.user.id)
      .eq("status", "active")
      .maybeSingle();
    if (!owner) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "An active administrative account is required." },
        { status: 403 },
      );
    }
    await attempt.run("release");
    await recordAdminEvent(
      request,
      {
        userId: data.user.id,
        email: data.user.email || "",
        kind: "platform",
        organizationId: null,
      },
      "login.password_verified",
      "info",
      loginDetails,
    );
    {
      // Platform administrators must complete native MFA.
      const { data: factors, error: factorError } =
        await supabase.auth.mfa.listFactors();
      if (factorError) throw factorError;
      let factor = factors.totp.find((f) => f.status === "verified");
      let qrCode: string | undefined;
      if (!factor) {
        // Replace abandoned setup factors, never remove a verified factor.
        for (const pending of factors.all.filter(
          (f) => f.factor_type === "totp" && f.status === "unverified",
        ))
          await supabase.auth.mfa.unenroll({ factorId: pending.id });
        const { data: enrollment, error } = await supabase.auth.mfa.enroll(
          totpEnrollment("CoovantaOS administrator"),
        );
        if (error) throw error;
        factor = enrollment as unknown as typeof factor;
        qrCode = enrollment.totp.qr_code;
      }
      if (!factor) throw new Error("MFA setup failed");
      // A fresh MFA challenge is created when the code is submitted.
      return NextResponse.json({
        requiresMFA: true,
        factorId: factor.id,
        qrCode,
      });
    }
  } catch {
    return NextResponse.json(
      { error: "Unable to sign in. Try again later." },
      { status: 503 },
    );
  } finally {
    await attempt?.release();
  }
}
