import { cookies } from "next/headers";
import { COOPERATIVE_LOGIN_COOKIE } from "@/lib/cooperative-access";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { clearStaffSession } from "@/lib/staff-auth";
export async function POST(request: Request) {
  const actor = await cooperativeActor();
  if (actor) await recordAdminEvent(request, actor, "logout", "success");
  await clearStaffSession();
  (await cookies()).delete(COOPERATIVE_LOGIN_COOKIE);
  const { error } = await (await createClient()).auth.signOut();
  return error
    ? NextResponse.json(
        { error: "Unable to complete sign out" },
        { status: 503 },
      )
    : NextResponse.json({ success: true });
}
