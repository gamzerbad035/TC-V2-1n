import { NextResponse } from "next/server";
import {
  BASE_DOMAIN,
  localHost,
  tenantSubdomain,
} from "@/lib/cooperative-domain-policy";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { businessDatabase } from "@/lib/business/database";
import { requestTenant } from "@/lib/tenant-host";
import { allowAuthRequest } from "@/lib/auth-actions";
import { guardTurnstile } from "@/lib/turnstile";

import { sendEmail } from "@/lib/email";
import { businessCodeEmail } from "@/lib/business/code-email";

export async function POST(request: Request) {
  const host = request.headers.get("host")?.toLowerCase() ?? "";
  const signup =
    [BASE_DOMAIN, "www." + BASE_DOMAIN].includes(host) || localHost(host);
  if (!signup && !tenantSubdomain(host))
    return NextResponse.json(
      { error: "Use your business website." },
      { status: 403 },
    );
  const origin = request.headers.get("origin");
  if (origin && origin !== (localHost(host) ? "http://" : "https://") + host)
    return NextResponse.json(
      { error: "Use this website to continue." },
      { status: 403 },
    );
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  const challenge = await guardTurnstile(
    request,
    body.token,
    signup ? "signup" : "login",
  );
  if (challenge) return challenge;
  const tenant = signup ? null : await requestTenant(request);
  if (!signup && tenant?.kind !== "business")
    return NextResponse.json(
      { error: "Use the cooperative sign-in." },
      { status: 403 },
    );
  const verify = body.code !== undefined;
  if (
    !(await allowAuthRequest(
      (verify ? "business-verify:" : "business-email:") + email,
      verify ? 6 : 4,
    ))
  )
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  const auth = await createClient();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (user)
    return NextResponse.json(
      { error: "You already have an active session. Reload to continue." },
      { status: 409 },
    );
  if (verify) {
    if (typeof body.code !== "string" || !/^\d{6,10}$/.test(body.code))
      return NextResponse.json(
        { error: "Enter the numeric code from your email." },
        { status: 400 },
      );
    const { error } = await auth.auth.verifyOtp({
      email,
      token: body.code,
      type: "email",
    });
    if (error)
      return NextResponse.json(
        {
          error:
            "This code is invalid or expired. Check your latest email or request a new code.",
        },
        { status: 400 },
      );
    return NextResponse.json({ verified: true });
  }
  const admin = createAdminClient();
  const accepted = { message: "Check your inbox for your Business POS code." };
  if (tenant?.kind === "business") {
    const [cashier, owner] = await Promise.all([
      businessDatabase()
        .from("business_cashiers")
        .select("email")
        .eq("organization_id", tenant.id)
        .eq("email", email)
        .maybeSingle(),
      admin.auth.admin.getUserById(tenant.owner_id),
    ]);
    if (cashier.error || owner.error)
      return NextResponse.json(
        { error: "Sign-in is temporarily unavailable." },
        { status: 503 },
      );
    if (!cashier.data && owner.data.user?.email?.toLowerCase() !== email)
      return NextResponse.json(accepted);
  }
  const link = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  const code = link.data.properties?.email_otp;
  if (link.error || !code || !/^\d{6,10}$/.test(code))
    return NextResponse.json(
      { error: "We couldn’t prepare your code. Please try again." },
      { status: 503 },
    );
  const sent = await sendEmail({
    to: email,
    ...businessCodeEmail(code, signup),
  });
  if (!sent.success)
    return NextResponse.json(
      { error: "We couldn’t send your code. Please try again." },
      { status: 503 },
    );
  return NextResponse.json(accepted);
}
