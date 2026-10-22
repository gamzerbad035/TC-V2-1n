import { NextResponse } from "next/server";
// Public ID-to-email disclosure is retired. Resolve credentials only inside login.
export async function GET() {
  return NextResponse.json(
    { error: "Sign in with your Cooperative ID and password" },
    { status: 410 },
  );
}
