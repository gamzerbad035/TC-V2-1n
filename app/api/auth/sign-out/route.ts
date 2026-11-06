import { NextResponse } from "next/server";
import { signOutBrowser } from "@/lib/browser-sign-out";
export async function POST() {
  try {
    await signOutBrowser();
    return NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to complete sign out" },
      { status: 503 },
    );
  }
}
