import { NextResponse } from "next/server";
import {
  continueCooperativeOnboarding,
  readCooperativeOnboarding,
  onboardingSession,
} from "@/lib/cooperative-onboarding";
import { allowAuthRequest } from "@/lib/auth-actions";
export async function GET(request: Request) {
  try {
    const data = await readCooperativeOnboarding(
      new URL(request.url).searchParams.get("reference") || undefined,
    );
    return data
      ? NextResponse.json(data, {
          headers: { "Cache-Control": "private, no-store" },
        })
      : NextResponse.json(
          {
            error:
              "Registration session expired. Use Track application to verify your email and continue.",
          },
          { status: 401 },
        );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Registration unavailable",
      },
      { status: 503 },
    );
  }
}
export async function POST(request: Request) {
  try {
    const session = await onboardingSession();
    if (!session)
      return NextResponse.json(
        { error: "Registration session expired" },
        { status: 401 },
      );
    if (!(await allowAuthRequest("onboarding:" + session.organization_id, 20)))
      return NextResponse.json(
        { error: "Please wait before retrying checkout." },
        { status: 429 },
      );
    const current = await readCooperativeOnboarding();
    if (!current || current.paymentState !== "unpaid")
      return NextResponse.json({ statusUrl: "/auth/registration-status" });
    return NextResponse.json(
      await continueCooperativeOnboarding(new URL(request.url).origin,"",undefined,current.invoice?.status==="pending"?current.invoice.reference:undefined),
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Checkout unavailable",
      },
      { status: 409 },
    );
  }
}
