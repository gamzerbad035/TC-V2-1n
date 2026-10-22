import { NextResponse } from "next/server";
import {
  platformActor,
  consoleSettings,
  recordAdminEvent,
} from "@/lib/console/server";
import { settingsInput } from "@/lib/console/policy";
import { createAdminClient } from "@/lib/supabase/server";
export async function GET() {
  if (!(await platformActor()))
    return NextResponse.json(
      { error: "Administrator access required" },
      { status: 403 },
    );
  try {
    return NextResponse.json({
      settings: await consoleSettings(),
      integrations: {
        email: !!process.env.RESEND_API_KEY,
        payments: !!process.env.PAYSTACK_SECRET_KEY,
        sms: !!process.env.TERMII_API_KEY,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Settings unavailable" },
      { status: 503 },
    );
  }
}
export async function PUT(request: Request) {
  const actor = await platformActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator access required" },
      { status: 403 },
    );
  try {
    const parsed = settingsInput.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message },
        { status: 400 },
      );
    const { error } = await createAdminClient()
      .from("console_settings")
      .update({
        ...parsed.data,
        updated_by: actor.userId,
        updated_at: new Date().toISOString(),
      })
      .eq("singleton", true)
      .select("singleton")
      .single();
    if (error) throw error;
    await recordAdminEvent(request, actor, "settings.updated", "success", {
      fields: Object.keys(parsed.data),
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to save settings" },
      { status: 503 },
    );
  }
}
