import { signOutBrowser } from "@/lib/browser-sign-out";
import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/staff-auth";
import { recordAdminEvent } from "@/lib/console/server";
export async function POST(request: Request) {
  try {
    const session = await getStaffSession().catch(() => null);
    await signOutBrowser();
    if (session)
      await recordAdminEvent(
        request,
        {
          userId: session.staffUserId,
          email: session.email,
          kind: "cooperative",
          organizationId: session.organizationId,
        },
        "staff.logout",
        "info",
        { staffId: session.staffDbId, role: session.role },
      );
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Sign-out could not complete. Please retry." },
      { status: 503 },
    );
  }
}
