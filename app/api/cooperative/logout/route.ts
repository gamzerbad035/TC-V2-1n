import { signOutBrowser } from "@/lib/browser-sign-out";
import { NextResponse } from "next/server";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
export async function POST(request: Request) {
  const actor = await cooperativeActor().catch(() => null);
  try {
    await signOutBrowser();
    if (actor) await recordAdminEvent(request, actor, "logout", "success");
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to complete sign out" },
      { status: 503 },
    );
  }
}
