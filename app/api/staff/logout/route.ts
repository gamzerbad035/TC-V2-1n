import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { clearStaffSession, getStaffSession } from "@/lib/staff-auth";
import { recordAdminEvent } from "@/lib/console/server";
export async function POST(request: Request) {
  try {
    const session = await getStaffSession().catch(() => null);
    await clearStaffSession();
    await (await createClient()).auth.signOut();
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
