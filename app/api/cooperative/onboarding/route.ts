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
              "Registration session expired. Contact support with your Cooperative ID.",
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
export async function POST() {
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
    return NextResponse.json(await continueCooperativeOnboarding());
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Checkout unavailable",
      },
      { status: 409 },
    );
  }
}
