import { preparePhoto } from "./image";
import { audit, officer } from "@/lib/desk/server";
import { z } from "zod";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { rejection } from "@/lib/whatsapp/errors";
import { waConfig, sendReply } from "@/lib/whatsapp/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";
const json = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (error: string, status = 503) => json({ error }, status);
async function owner() {
  const actor = await platformActor();
  if (!actor) return null;
  const { data, error } = await createAdminClient()
    .from("super_admins")
    .select("id")
    .eq("user_id", actor.userId)
    .eq("role", "super_admin")
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  return data ? actor : null;
}
const fields =
  "id,display_name,customer,state,owner_id,owner_name,last_inbound,last_activity,preview";
async function identity(req: Request, desk: boolean) {
  if (!desk) {
    const actor = await owner();
    return actor ? { ...actor, staff: null } : null;
  }
  const staff = await officer(req, "whatsapp");
  return staff
    ? {
        staff,
        userId: staff.id,
        name: staff.name,
        email: staff.email,
        kind: "platform" as const,
        organizationId: null,
      }
    : null;
}
export async function readWhatsApp(req: Request, desk: boolean) {
  try {
    const actor = await identity(req, desk);
    if (!actor)
      return fail("Access is restricted to active platform owners.", 403);
    const { line, verified, inbound, outbound, automatic } = waConfig();
    const params = new URL(req.url).searchParams;
    const id = params.get("id"),
      before = params.get("before");
    if (id && !z.string().uuid().safeParse(id).success)
      return fail("Invalid conversation.", 400);
    if (
      before &&
      !z.string().datetime({ offset: true }).safeParse(before).success
    )
      return fail("Invalid date.", 400);
    const db = createAdminClient();
    if (id) {
      const thread = await db
        .from("wa_threads")
        .select(fields)
        .eq("line_id", line)
        .eq("id", id)
        .maybeSingle();
      if (thread.error) throw thread.error;
      if (!thread.data) return fail("Conversation unavailable.", 404);
      let q = db
        .from("wa_messages")
        .select("id,sender,body,delivery,created_at,meta_error_code")
        .eq("thread_id", id);
      if (before) q = q.lt("created_at", before);
      const msgs = await q
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(101);
      if (msgs.error) throw msgs.error;
      return json({
        thread: thread.data,
        messages: msgs.data
          .slice(0, 100)
          .reverse()
          .map((m) =>
            actor.staff && !actor.staff.permissions.includes("diagnostics")
              ? { ...m, meta_error_code: null }
              : m,
          ),
        more: msgs.data.length > 100,
      });
    }
    let q = db.from("wa_threads").select(fields).eq("line_id", line);
    const filter = params.get("state");
    if (filter === "mine") q = q.eq("owner_id", actor.userId);
    else if (
      filter &&
      ["waiting", "resolved", "active", "bot", "stopped"].includes(filter)
    )
      q = q.eq("state", filter);
    if (before) q = q.lt("last_activity", before);
    const rows = await q.order("last_activity", { ascending: false }).limit(51);
    if (rows.error) throw rows.error;
    return json({
      threads: rows.data.slice(0, 50),
      more: rows.data.length > 50,
      me: actor.userId,
      config: { verified, inbound, outbound, automatic },
    });
  } catch {
    return fail("Could not load WhatsApp. Check your session and try again.");
  }
}
const base = z.object({ id: z.string().uuid() });
const action = z.union([
  base.extend({ action: z.enum(["take", "release", "resolve", "takeover"]) }),
  base.extend({
    action: z.literal("reply"),
    key: z.string().uuid(),
    body: z
      .string()
      .trim()
      .max(4096)
      .refine((s) => !s.includes("\0")),
  }),
]);
export async function writeWhatsApp(req: Request, desk: boolean) {
  try {
    const mime = req.headers
      .get("content-type")
      ?.split(";")[0]
      .trim()
      .toLowerCase();
    const multipart = mime === "multipart/form-data";
    if (
      !hasSameRequestOrigin(req) ||
      (multipart ? !req.headers.has("origin") : mime !== "application/json")
    )
      return fail("Invalid request.", 400);
    const actor = await identity(req, desk);
    if (
      !actor ||
      (actor.staff && !actor.staff.permissions.includes("wa_reply"))
    )
      return fail("Access denied.", 403);
    if (multipart && Number(req.headers.get("content-length")) > 3200000)
      return fail("Choose a JPEG or PNG up to 3 MB.", 413);
    let file: File | undefined;
    let values: unknown;
    if (multipart) {
      const form = await req.formData().catch(() => null);
      const image = form?.get("image");
      if (
        !form ||
        form.get("action") !== "reply" ||
        form.getAll("image").length !== 1 ||
        !image ||
        typeof image === "string" ||
        !image.size ||
        image.size > 3000000 ||
        !["image/jpeg", "image/png"].includes(image.type)
      )
        return fail("Choose one JPEG or PNG up to 3 MB.", 400);
      file = image;
      values = {
        id: form.get("id"),
        action: "reply",
        key: form.get("key"),
        body: form.get("body") ?? "",
      };
    } else values = await req.json().catch(() => null);
    const parsed = action.safeParse(values);
    if (
      !parsed.success ||
      (parsed.data.action === "reply" &&
        (file ? parsed.data.body.length > 1024 : !parsed.data.body))
    )
      return fail(
        file
          ? "Keep your caption within 1,024 characters."
          : "Check the conversation and your message.",
        400,
      );
    const input = parsed.data,
      db = createAdminClient(),
      config = waConfig();
    if (
      actor.staff &&
      (input.action === "takeover" ||
        (input.action === "resolve" &&
          !actor.staff.permissions.includes("resolve")))
    )
      return fail("You do not have permission for this action.", 403);
    const query = () => db.from("wa_threads");
    const stale = () =>
      fail("This conversation has changed. Refresh before continuing.", 409);
    if (input.action === "reply") {
      const t = await query()
        .select("customer,reply_phone,last_inbound")
        .eq("id", input.id)
        .eq("line_id", config.line)
        .eq("state", "active")
        .eq("owner_id", actor.userId)
        .maybeSingle();
      if (t.error) throw t.error;
      if (!t.data) return stale();
      if (!config.outbound)
        return fail("Connect Meta before sending a reply.", 409);
      if (Date.parse(t.data.last_inbound) + 86400000 <= Date.now())
        return fail("The 24-hour reply window has closed.", 409);
      const photo = file ? await preparePhoto(file) : null;
      if (file && !photo)
        return fail(
          "This image cannot be processed. Choose a smaller JPEG or PNG.",
          400,
        );
      const {
        status: result,
        code,
        http,
      } = await sendReply({
        thread: input.id,
        customer: t.data.reply_phone || t.data.customer,
        actor: actor.userId,
        expected: "active",
        key: "agent:" + input.id + ":" + input.key,
        body: photo ? ("[Image] " + input.body).trim() : input.body,
        photo: photo ? { blob: photo, caption: input.body } : undefined,
        payload: {
          type: "text",
          text: { body: input.body, preview_url: false },
        },
      });
      if (actor.staff)
        await audit(actor.staff, "WhatsApp reply · " + result, input.id);
      else
        await recordAdminEvent(
          req,
          actor,
          "whatsapp.reply",
          result === "accepted" ? "success" : "failure",
          { thread: input.id, result, code, http },
        );
      if (result === "failed")
        return json(
          {
            error:
              actor.staff && !actor.staff.permissions.includes("diagnostics")
                ? "Could not deliver the reply. Contact the platform owner."
                : rejection(code ?? null, http),
            rejected: true,
          },
          409,
        );
      if (result !== "accepted")
        return fail(
          "Delivery is unconfirmed. Check the thread before sending again.",
          409,
        );
    } else {
      const taking = input.action === "take" || input.action === "takeover";
      let q = query()
        .update({
          state: taking
            ? "active"
            : input.action === "release"
              ? "waiting"
              : "resolved",
          owner_id: taking ? actor.userId : null,
          owner_name: taking ? actor.name : null,
          last_activity: new Date().toISOString(),
        })
        .eq("id", input.id)
        .eq("line_id", config.line);
      q =
        input.action === "takeover"
          ? q.eq("state", "active")
          : taking
            ? q.in("state", ["waiting", "bot", "resolved"]).is("owner_id", null)
            : q.eq("state", "active").eq("owner_id", actor.userId);
      const changed = await q.select("id").maybeSingle();
      if (changed.error) throw changed.error;
      if (!changed.data) return stale();
      if (actor.staff)
        await audit(actor.staff, "WhatsApp · " + input.action, input.id);
      else
        await recordAdminEvent(
          req,
          actor,
          "whatsapp." + input.action,
          "success",
          { thread: input.id },
        );
    }
    return json({ ok: true });
  } catch {
    return fail(
      "Could not confirm the action. Refresh the thread before trying again.",
    );
  }
}
