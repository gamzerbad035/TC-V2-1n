import { NextResponse } from "next/server";
import { signOutBrowser } from "@/lib/browser-sign-out";
export async function POST() {
  try {
    await signOutBrowser();
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Sign out could not complete. Please retry." },
      { status: 503 },
    );
  }
}
