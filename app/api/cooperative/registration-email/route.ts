import { guardTurnstile } from "@/lib/turnstile";
import { NextResponse } from "next/server";
import { normalizeEmail } from "@/lib/auth-input";
import {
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
      { error: "Email verification is unavailable. Please try again shortly." },
      { status: 503 },
    );
  }
}
