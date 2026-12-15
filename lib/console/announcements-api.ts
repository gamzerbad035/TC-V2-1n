import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  announcementInput,
  announcementEmail,
  canPublishMemberAnnouncements,
} from "./policy";
import {
  platformActor,
  cooperativeActor,
  consoleSettings,
  recordAdminEvent,
} from "./server";
const summaryFields =
  "id,title,message,category,status,send_email,recipient_count,created_at,expires_at";
export async function announcementsApi(
  request: Request,
  scope: "platform" | "members",
) {
  try {
    const actor =
      scope === "platform" ? await platformActor() : await cooperativeActor();
    if (!actor)
      return NextResponse.json(
        { error: "Administrator access required" },
        { status: 403 },
      );
    if (
      request.method !== "PATCH" &&
      scope === "members" &&
      (!("organization" in actor) ||
        !canPublishMemberAnnouncements(actor.organization, true))
    )
      return NextResponse.json(
        { error: "An active Standard or Premium plan is required." },
        { status: 403 },
      );
    const db = createAdminClient();
    if (request.method === "GET") {
      const settings = await consoleSettings();
      let q = db
        .from("console_announcements")
        .select(summaryFields)
        .eq("scope", scope)
        .order("created_at", { ascending: false })
        .limit(100);
      if (actor.organizationId)
        q = q.eq("organization_id", actor.organizationId);
      const { data, error } = await q;
      if (error) throw error;
      const { data: batches, error: batchError } =
        scope === "platform" && data?.length
          ? await db
              .from("announcement_email_batches")
              .select("announcement_id,status,recipient_count")
              .in(
                "announcement_id",
                data.map((a) => a.id),
              )
          : { data: [], error: null };
      if (batchError) throw batchError;
      return NextResponse.json({
        announcements: (data || []).map((a) => ({
          ...a,
          email_progress: (batches || []).filter(
            (b) => b.announcement_id === a.id,
          ),
        })),
        canPublish:
          scope === "platform" ||
          ("organization" in actor &&
            canPublishMemberAnnouncements(
              actor.organization,
              settings.member_broadcasts_enabled,
            )),
        emailReady:
          !!process.env.RESEND_API_KEY && settings.email_broadcasts_enabled,
      });
    }
    if (request.method === "PATCH") {
      let body;
      try {
        body = await request.json();
      } catch {
        return NextResponse.json(
          { error: "Invalid request body" },
          { status: 400 },
        );
      }
      if (
        !body ||
        typeof body.id !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(body.id)
      )
        return NextResponse.json(
          { error: "Invalid announcement" },
          { status: 400 },
        );
      let q = db
        .from("console_announcements")
        .update({ status: "withdrawn" })
        .eq("id", body.id)
        .eq("scope", scope);
      if (actor.organizationId)
        q = q.eq("organization_id", actor.organizationId);
      const { data, error } = await q.select("id").maybeSingle();
      if (error) throw error;
      if (!data)
        return NextResponse.json(
          { error: "Announcement not found" },
          { status: 404 },
        );
      await recordAdminEvent(
        request,
        actor,
        "announcement.withdrawn",
        "success",
        { announcementId: data.id },
      );
      return NextResponse.json({ success: true });
    }
    const settings = await consoleSettings();
    if (
      scope === "members" &&
      (!("organization" in actor) ||
        !canPublishMemberAnnouncements(
          actor.organization,
          settings.member_broadcasts_enabled,
        ))
    )
      return NextResponse.json(
        {
          error:
            "Member announcements require an active Standard or Premium subscription and platform availability.",
        },
        { status: 403 },
      );
    const parsed = announcementInput.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid announcement" },
        { status: 400 },
      );
    const input = parsed.data;
    if (scope === "members" && input.send_email)
      return NextResponse.json(
        {
          error:
            "Cooperative announcements are delivered on member dashboards.",
        },
        { status: 400 },
      );
    if (
      input.send_email &&
      (!settings.email_broadcasts_enabled || !process.env.RESEND_API_KEY)
    )
      return NextResponse.json(
        {
          error:
            "Broadcast email is disabled or the email provider is not configured.",
        },
        { status: 409 },
      );
    // A retried publication request must not create a duplicate campaign.
    const { data: existing, error: existingError } = await db
      .from("console_announcements")
      .select(
        "id,created_by,scope,organization_id,title,message,category,send_email,expires_at",
      )
      .eq("request_id", input.request_id)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) {
      if (
        existing.created_by !== actor.userId ||
        existing.scope !== scope ||
        existing.organization_id !== actor.organizationId ||
        existing.title !== input.title ||
        existing.message !== input.message ||
        existing.category !== input.category ||
        existing.send_email !== input.send_email ||
        (existing.expires_at ? Date.parse(existing.expires_at) : null) !==
          (input.expires_at ? Date.parse(input.expires_at) : null)
      )
        return NextResponse.json(
          { error: "Request ID already used" },
          { status: 409 },
        );
      return NextResponse.json({ id: existing.id });
    }
    let emails: string[] = [];
    if (input.send_email) {
      const { data: organizations, error } = await db
        .from("organizations")
        .select("email,notification_email")
        .in("status", ["active", "approved", "pending"])
        .range(0, 9999);
      if (error) throw error;
      // Do not silently send to a truncated list if the platform grows past the configured query bound.
      const { count, error: countError } = await db
        .from("organizations")
        .select("id", { count: "exact", head: true })
        .in("status", ["active", "approved", "pending"]);
      if (countError || count !== organizations?.length)
        throw new Error("Recipient list incomplete");
      emails = [
        ...new Set(
          (organizations || [])
            .map((o) =>
              (o.notification_email || o.email || "").trim().toLowerCase(),
            )
            .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)),
        ),
      ];
      if (!emails.length)
        return NextResponse.json(
          { error: "No valid cooperative contact emails are available." },
          { status: 409 },
        );
    }
    const template = announcementEmail(
      input.title,
      input.message,
      settings.platform_name,
      settings.support_email,
    );
    const batches = [];
    for (let i = 0; i < emails.length; i += 100)
      batches.push(
        emails.slice(i, i + 100).map((to) => ({
          from:
            process.env.BROADCAST_FROM_EMAIL ||
            "CoovantaOS <info@coovantaos.com.ng>",
          to: [to],
          reply_to: settings.support_email,
          ...template,
        })),
      );
    const { data: id, error } = await db.rpc("publish_console_announcement", {
      p_announcement: {
        ...input,
        scope,
        organization_id: actor.organizationId,
        created_by: actor.userId,
        recipient_count: emails.length,
      },
      p_batches: batches,
    });
    if (error) {
      if (error.code === "23505")
        return NextResponse.json(
          {
            error:
              "This announcement was already published. Refresh your history.",
          },
          { status: 409 },
        );
      throw error;
    }
    await recordAdminEvent(
      request,
      actor,
      "announcement.published",
      "success",
      { announcementId: id, scope, recipients: emails.length },
    );
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    console.error("Announcement operation failed", {
      code:
        error && typeof error === "object" && "code" in error
          ? error.code
          : undefined,
      operation: request.method,
      scope,
    });
    return NextResponse.json(
      { error: "Unable to update announcements. Please try again." },
      { status: 503 },
    );
  }
}
