import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { Resend } from "resend";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await cooperativeActor();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative administrator required." },
        { status: 403 },
      );
    const { id } = await params;
    if (!/^[a-f0-9-]{36}$/i.test(id))
      return NextResponse.json(
        { error: "Invalid member reference." },
        { status: 400 },
      );
    const db = createAdminClient();
    const { data: member, error: memberError } = await db
      .from("members")
      .select("id,email")
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .maybeSingle();
    if (memberError) throw Error("Lookup unavailable");
    if (!member)
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    const records = await Promise.all([
      db
        .from("admin_access_events")
        .select("created_at,details")
        .eq("organization_id", actor.organizationId)
        .in("event", [
          "support.account_email_sent",
          "support.password_reset_sent",
        ])
        .eq("details->>target_id", id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("admin_access_events")
        .select("created_at,details")
        .eq("organization_id", actor.organizationId)
        .eq("event", "member.created")
        .eq("details->>member_id", id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (records.some((r) => r.error)) throw Error("History unavailable");
    const latest = records
      .map((r) => r.data)
      .filter((r) => r !== null)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
    const messageId = latest?.details?.email_message_id;
    if (typeof messageId !== "string" || !messageId)
      return NextResponse.json(
        {
          status: "untracked",
          message:
            "This email has no delivery reference. Resend the account email to track a new attempt.",
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    if (!process.env.RESEND_API_KEY) throw Error("Tracking unavailable");
    const result = await new Resend(process.env.RESEND_API_KEY).emails.get(
      messageId,
    );
    if (
      result.error ||
      !result.data ||
      !result.data.to.some(
        (email) => email.toLowerCase() === member.email.toLowerCase(),
      )
    )
      throw Error("Tracking unavailable");
    const status = result.data.last_event;
    const message = ["delivered", "opened", "clicked"].includes(status)
      ? "The receiving email server accepted this message. Ask the member to check their inbox and spam folder."
      : ["bounced", "failed", "canceled", "complained"].includes(status)
        ? "This message was not successfully delivered or was reported as unwanted. Confirm the member’s email address and contact platform support before retrying."
        : "The email service is still processing delivery. Please wait and check again before resending.";
    return NextResponse.json(
      { status, message },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Delivery tracking is unavailable. Contact platform support to review the email provider’s delivery logs.",
      },
      { status: 503 },
    );
  }
}
