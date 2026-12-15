import { cooperativeActor, visibleAnnouncements } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { randomUUID } from "node:crypto";
const fail = (status = 503) =>
  Response.json({ error: "Inbox unavailable. Please retry." }, { status });
export async function GET(request: Request) {
  try {
    const a = await cooperativeActor();
    if (!a) return fail(401);
    const db = createAdminClient(),
      scope = { organization_id: a.organizationId, user_id: a.userId };
    const [mail, flags, pref, notices] = await Promise.all([
      db
        .from("notification_email_deliveries")
        .select("event_key,event,created_at,inbox_title,inbox_message")
        .eq("organization_id", a.organizationId)
        .eq("recipient", a.email)
        .is("member_id", null)
        .in("event", [
          "login.success",
          "subscription.expired",
          "subscription.reminder",
          "subscription.receipt",
          "marketing.newsletter",
          "marketing.update",
        ])
        .order("created_at", { ascending: false })
        .limit(100),
      db
        .from("inbox_state")
        .select("message_key,seen,starred,archived")
        .match(scope)
        .limit(1000),
      db
        .from("engagement_preferences")
        .select("subscribed")
        .match(scope)
        .eq("email", a.email)
        .maybeSingle(),
      visibleAnnouncements("platform"),
    ]);
    if (mail.error || flags.error || pref.error) return fail();
    const state = new Map<string, any>(
      flags.data.map((f) => [f.message_key, f]),
    );
    const items = [
      ...mail.data.map((m) => ({
        key: m.event_key,
        category:
          m.event === "login.success"
            ? "Security"
            : m.event.startsWith("marketing.")
              ? "Updates"
              : "Billing",
        title:
          m.inbox_title ||
          (m.event === "login.success"
            ? "New sign-in to your account"
            : "Your subscription has ended"),
        body:
          m.inbox_message ||
          (m.event === "login.success"
            ? "If you do not recognise this sign-in, reset your password and contact support."
            : "Open Subscription to review your plan."),
        date: m.created_at,
      })),
      ...notices.map((n) => ({
        key: "notice:" + n.id,
        category: "Notices",
        title: n.title,
        body: n.message,
        date: n.created_at,
      })),
    ]
      .map((m) => ({ ...m, ...state.get(m.key) }))
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    const unread = items.filter((m) => !m.seen && !m.archived).length;
    return Response.json(
      new URL(request.url).searchParams.has("summary")
        ? { unread }
        : { items, unread, subscribed: !!pref.data?.subscribed },
      { headers: { "Cache-Control": "private,no-store" } },
    );
  } catch {
    return fail();
  }
}
export async function POST(r: Request) {
  try {
    const a = await cooperativeActor();
    if (!a) return fail(401);
    if (!r.headers.get("content-type")?.startsWith("application/json"))
      return fail(400);
    const { field, value, keys } = await r.json();
    if (typeof value !== "boolean") return fail(400);
    const db = createAdminClient(),
      scope = { organization_id: a.organizationId, user_id: a.userId };
    if (field === "subscribed") {
      const { error } = await db
        .from("engagement_preferences")
        .upsert({
          ...scope,
          subscribed: value,
          email: a.email,
          token: randomUUID(),
          updated_at: new Date().toISOString(),
        });
      return error ? fail() : Response.json({ ok: true });
    }
    if (
      !["seen", "archived", "starred"].includes(field) ||
      !Array.isArray(keys) ||
      !keys.length ||
      keys.length > 120 ||
      keys.some((k) => typeof k !== "string" || !k.length || k.length > 320)
    )
      return fail(400);
    const { error } = await db
      .from("inbox_state")
      .upsert(
        keys.map((message_key) => ({ ...scope, message_key, [field]: value })),
      );
    return error ? fail() : Response.json({ ok: true });
  } catch {
    return fail();
  }
}
