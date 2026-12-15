import { ADMIN_WORKER, ADMIN_INGRESS } from "@/lib/admin-gateway";
import { NextResponse } from "next/server";
export async function guardTurnstile(
  request: Request,
  token: unknown,
  action: "login" | "signup" | "newsletter" | "contact",
) {
  const secret = process.env.TURNSTILE_SECRET_KEY,
    site = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  // An unconfigured installation remains usable until the operator provisions a widget.
  // Either configured key or an explicit enable requires complete, valid configuration.
  if (!secret && !site && process.env.TURNSTILE_ENABLED !== "true") return null;
  if (!secret || !site)
    return NextResponse.json(
      { error: "Security verification is temporarily unavailable." },
      { status: 503 },
    );
  if (typeof token !== "string" || !token || token.length > 2048)
    return NextResponse.json(
      { error: "Please complete the security check." },
      { status: 400 },
    );
  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret, response: token }),
        signal: AbortSignal.timeout(10000),
      },
    );
    const result = await response.json();
    const rawHost = request.headers.get("host") || new URL(request.url).host;
    const hostname = new URL("https://" + rawHost).hostname;
    if (!response.ok) throw Error("Siteverify unavailable");
    if (
      result.success !== true ||
      result.action !== action ||
      result.hostname !== (hostname === ADMIN_INGRESS ? ADMIN_WORKER : hostname)
    )
      return NextResponse.json(
        {
          error:
            "Security check expired or could not be verified. Please try again.",
        },
        { status: 400 },
      );
    return null;
  } catch {
    return NextResponse.json(
      {
        error:
          "Security verification is temporarily unavailable. Please try again.",
      },
      { status: 503 },
    );
  }
}
