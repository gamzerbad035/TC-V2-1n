import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  platformActor,
  consoleSettings,
  recordAdminEvent,
} from "@/lib/console/server";
export const maxDuration = 60;
export async function POST(request: Request) {
  const actor = await platformActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator access required" },
      { status: 403 },
    );
  try {
    const settings = await consoleSettings();
    if (!settings.email_broadcasts_enabled || !process.env.RESEND_API_KEY)
      return NextResponse.json(
        { error: "Broadcast email is disabled or unavailable" },
        { status: 409 },
      );
    const { id } = await request.json();
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))
      return NextResponse.json(
        { error: "Invalid announcement" },
        { status: 400 },
      );
    const db = createAdminClient();
    const { data: campaign, error: campaignError } = await db
      .from("console_announcements")
      .select("id")
      .eq("id", id)
      .eq("scope", "platform")
      .eq("status", "published")
      .eq("send_email", true)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .maybeSingle();
    if (campaignError) throw campaignError;
    if (!campaign)
      return NextResponse.json(
        { error: "Published email announcement not found" },
        { status: 404 },
      );
    const { data: claimed, error } = await db.rpc(
      "claim_announcement_email_batch",
      { p_announcement_id: id },
    );
    if (error) throw error;
    const batch = claimed?.[0];
    if (!batch)
      return NextResponse.json({
        processed: 0,
        message:
          "No available batch. Check pending, processing or review status.",
      });
    let response: Response;
    try {
      response = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `trustcoop-announcement/${batch.id}`,
        },
        body: JSON.stringify(batch.payload),
        signal: AbortSignal.timeout(25000),
      });
    } catch {
      // Leave the immutable batch leased; a retry uses the same provider idempotency key.
      return NextResponse.json(
        {
          error:
            "Provider response was interrupted. Wait two minutes before retrying this batch.",
        },
        { status: 503 },
      );
    }
    if (!response.ok) {
      await db
        .from("announcement_email_batches")
        .update({
          status: "failed",
          lease_until: null,
          error_code: `provider_${response.status}`,
        })
        .eq("id", batch.id);
      await recordAdminEvent(
        request,
        actor,
        "announcement.email_failed",
        "failure",
        {
          announcementId: id,
          batchId: batch.id,
          providerStatus: response.status,
        },
      );
      return NextResponse.json(
        {
          error:
            "Email provider rejected the batch. Check the sender domain and provider limits, then retry.",
        },
        { status: 502 },
      );
    }
    const result = await response.json();
    if (
      !Array.isArray(result.data) ||
      result.data.length !== batch.recipient_count
    )
      return NextResponse.json(
        {
          error:
            "Unexpected provider response. Wait two minutes before retrying.",
        },
        { status: 503 },
      );
    const { error: updateError } = await db
      .from("announcement_email_batches")
      .update({
        status: "submitted",
        lease_until: null,
        submitted_at: new Date().toISOString(),
        provider_ids: result.data,
        error_code: null,
      })
      .eq("id", batch.id);
    if (updateError) throw updateError;
    await recordAdminEvent(
      request,
      actor,
      "announcement.email_submitted",
      "success",
      {
        announcementId: id,
        batchId: batch.id,
        recipients: batch.recipient_count,
      },
    );
    return NextResponse.json({ processed: batch.recipient_count });
  } catch {
    return NextResponse.json(
      { error: "Unable to send this batch. Check history before retrying." },
      { status: 503 },
    );
  }
}
