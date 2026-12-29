import { NextResponse } from "next/server";
import {
  platformActor,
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
    const {data,error}=await createAdminClient().from("console_settings")
      .select("platform_name,support_email,email_broadcasts_enabled,member_broadcasts_enabled,maintenance_notice,countdown_enabled,maintenance_enabled,updated_at")
      .eq("singleton",true).single();
    if(error||!data)throw Error();
    const {updated_at,...settings}=data;
    return NextResponse.json({
      settings, revision: updated_at,
      integrations: {
        email: !!process.env.RESEND_API_KEY,
        payments: !!process.env.PAYSTACK_SECRET_KEY,
      },
    }, {headers:{"Cache-Control":"private, no-store"}});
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
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body))
      return NextResponse.json({ error: "Invalid settings." }, { status: 400 });

    // Older clients may send the revision in a header. Keep the exact
    // database timestamp, including any fractional seconds, for the update.
    const header = request.headers.get("x-settings-revision");
    const { revision = header, ...fields } = body;
    if (
      typeof revision !== "string" ||
      !Number.isFinite(Date.parse(revision)) ||
      (header !== null && header !== revision)
    )
      return NextResponse.json({ error: "Reload platform settings before saving." }, { status: 409 });
    const parsed = settingsInput.safeParse(fields);
    if (!parsed.success)
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message },
        { status: 400 },
      );
    const { data, error } = await createAdminClient()
      .from("console_settings")
      .update({
        ...parsed.data,
        updated_by: actor.userId,
        updated_at: new Date().toISOString(),
      })
      .eq("singleton", true)
      .eq("updated_at",revision)
      .select("updated_at")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({error:"Another administrator changed settings. Reload the latest version to review their changes."},{status:409});
    await recordAdminEvent(request, actor, "settings.updated", "success", {
      fields: Object.keys(parsed.data),
    });
    return NextResponse.json({ success: true, revision: data.updated_at, settings: parsed.data });
  } catch {
    return NextResponse.json(
      { error: "Unable to save settings" },
      { status: 503 },
    );
  }
}
