import { NextResponse } from "next/server";
import { clearSuperAdminSession } from "@/lib/super-admin-auth";
import { createClient } from "@/lib/supabase/server";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
export async function POST(request: Request) {
  const actor = await platformActor();
  await recordAdminEvent(request, actor, "logout", "success");
  await clearSuperAdminSession();
  const { error } = await (await createClient()).auth.signOut();
  return error
    ? NextResponse.json(
        { error: "Unable to complete sign out" },
        { status: 503 },
      )
    : NextResponse.json({ success: true });
}
