import { signOutBrowser } from "@/lib/browser-sign-out";
import { NextResponse } from "next/server";

export async function POST() {
  try {
    await signOutBrowser();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Member Logout] Error:", error);
    return NextResponse.json({ error: "Logout failed" }, { status: 500 });
  }
}
