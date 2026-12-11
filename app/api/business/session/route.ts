import { NextResponse } from "next/server";
import {
  BASE_DOMAIN,
  localHost,
  tenantSubdomain,
} from "@/lib/cooperative-domain-policy";
import { createClient } from "@/lib/supabase/server";
import { businessDatabase } from "@/lib/business/database";
import { requestTenant } from "@/lib/tenant-host";
import { allowAuthRequest } from "@/lib/auth-actions";
import { guardTurnstile } from "@/lib/turnstile";

export async function POST(request: Request) {
  const host = request.headers.get("host")?.toLowerCase() ?? "";
  const signup =
    [BASE_DOMAIN, "www." + BASE_DOMAIN].includes(host) || localHost(host);
  if (!signup && !tenantSubdomain(host))
    return NextResponse.json(
      { error: "Use your business website." },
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
  if (!signup && (await requestTenant(request))?.kind !== "business")
    return NextResponse.json(
      { error: "Use the cooperative sign-in." },
      { status: 403 },
    );
  if (!(await allowAuthRequest("business-email:" + email, 4)))
    return NextResponse.json(
      { error: "Please wait before requesting another link." },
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
  const origin = (localHost(host) ? "http://" : "https://") + host;
  const tenant = signup ? null : await requestTenant(request);
  const invited =
    tenant?.kind === "business"
      ? await businessDatabase()
          .from("business_cashiers")
          .select("email")
          .eq("organization_id", tenant.id)
          .eq("email", email)
          .maybeSingle()
      : null;
  const { error } = await auth.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: signup || !!invited?.data,
      emailRedirectTo: origin + "/api/business/session/callback",
    },
  });
  if (error && signup)
    return NextResponse.json(
      { error: "The sign-in email could not be sent. Please retry." },
      { status: 503 },
    );
  return NextResponse.json({
    message: "Check your email for a sign-in link. Open it in this browser.",
  });
}
