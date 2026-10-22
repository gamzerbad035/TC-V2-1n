import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
// Member deposits now use the cooperative receiving account and verified receipt flow.
// Do not create orphaned personal DVAs through the retired endpoint.
export async function POST() {
  try {
    if (!(await getMemberSession(true)))
      return NextResponse.json(
        { error: "Sign in to continue." },
        { status: 401 },
      );
    return NextResponse.json(
      {
        error:
          "Use your cooperative receiving account from the Wallet page to deposit funds.",
        redirectTo: "/member/wallet",
      },
      { status: 409 },
    );
  } catch {
    return NextResponse.json(
      { error: "Session verification is temporarily unavailable." },
      { status: 503 },
    );
  }
}
export async function GET() {
  try {
    if (!(await getMemberSession(true)))
      return NextResponse.json(
        { error: "Sign in to continue." },
        { status: 401 },
      );
    return NextResponse.json(
      { redirectTo: "/member/wallet", personalAccountCreationAvailable: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Session verification is temporarily unavailable." },
      { status: 503 },
    );
  }
}
