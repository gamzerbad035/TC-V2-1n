import { hasSameRequestOrigin } from "@/lib/request-origin";
import { guardTurnstile } from "@/lib/turnstile";
import { NextResponse } from "next/server";
import { normalizeEmail } from "@/lib/auth-input";
import {
  verifyRegistrationPhone,
  sendRegistrationCode,
  verifyRegistrationCode,
} from "@/lib/cooperative-email-code";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body.email);
    if (!email)
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400 },
      );
    if (body.action === "sms" || body.action === "confirm-sms") {
      if (
        !request.headers.get("origin") ||
        !hasSameRequestOrigin(request) ||
        !request.headers.get("content-type")?.startsWith("application/json")
      )
        return NextResponse.json(
          { error: "Invalid request." },
          { status: 403 },
        );
      const result = await verifyRegistrationPhone(
        email,
        body.phone,
        body.action === "sms"
          ? undefined
          : typeof body.code === "string"
            ? body.code
            : "",
      );
      if (result === "sent" || result === "verified")
        return NextResponse.json({ success: true, result });
      const errors = {
        expired: "Verify your email again.",
        limit: "Too many attempts. Please wait before trying again.",
        unavailable:
          "The text message could not be sent. Please try again later.",
        invalid: "The SMS code is incorrect or expired.",
      };
      return NextResponse.json(
        { error: errors[result], code: result },
        {
          status:
            result === "expired"
              ? 403
              : result === "limit"
                ? 429
                : result === "unavailable"
                  ? 503
                  : 400,
        },
      );
    }
    if (body.action === "send") {
      const botError = await guardTurnstile(
        request,
        body.turnstileToken,
        "signup",
      );
      if (botError) return botError;
      await sendRegistrationCode(email);
      return NextResponse.json({ success: true });
    }
    if (body.action === "verify") {
      if (
        !(await verifyRegistrationCode(
          email,
          typeof body.code === "string" ? body.code : "",
        ))
      )
        return NextResponse.json(
          { error: "The code is incorrect or has expired. Please try again." },
          { status: 400 },
        );
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  } catch {
    return NextResponse.json(
      {
        error: "Contact verification is unavailable. Please try again shortly.",
      },
      { status: 503 },
    );
  }
}
