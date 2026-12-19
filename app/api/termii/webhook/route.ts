import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const ok = () => Response.json({ received: true });
export async function POST(request: Request) {
  const secret = (
    process.env.TERMII_WEBHOOK_SECRET || process.env.TERMII_API_KEY
  )?.trim();
  if (
    !secret ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
  )
    return new Response(null, { status: 503 });
  const signature = request.headers.get("x-termii-signature") || "";
  if (!/^[a-f0-9]{128}$/i.test(signature))
    return new Response(null, { status: 401 });
  if (Number(request.headers.get("content-length")) > 65536)
    return new Response(null, { status: 413 });
  const raw = Buffer.from(await request.arrayBuffer());
  if (raw.length > 65536) return new Response(null, { status: 413 });
  if (
    !timingSafeEqual(
      createHmac("sha512", secret).update(raw).digest(),
      Buffer.from(signature, "hex"),
    )
  )
    return new Response(null, { status: 401 });
  let payload;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }
  const event = payload?.data ?? payload;
  if (
    !event ||
    (event.channel &&
      !["dnd", "generic", "sms"].includes(String(event.channel).toLowerCase()))
  )
    return ok();
  const id = event.message_id_str || event.message_id;
  const status = String(event.status || "")
    .toLowerCase()
    .trim();
  const state = /^(delivered|message delivered to handset|delivrd)$/.test(
    status,
  )
    ? "delivered"
    : /^(dnd active on phone number|message failed|failed|rejected|expired|undelivered|undeliv)$/.test(
          status,
        )
      ? "failed"
      : null;
  if (!state || typeof id !== "string" || !id || id.length > 180) return ok();
  // A late "sent" or repeated webhook cannot undo a final receipt or change units.
  const db = createAdminClient();
  for (const wait of [0, 350, 1100]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    const { data, error } = await db
      .from("member_sms_units")
      .update({ state })
      .eq("provider_id", id)
      .eq("state", "accepted")
      .select("position");
    if (error) return new Response(null, { status: 503 });
    if (data?.length) break;
    // A receipt may arrive just before the result of the send has been persisted.
    const existing = await db
      .from("member_sms_units")
      .select("position")
      .eq("provider_id", id)
      .maybeSingle();
    if (existing.error) return new Response(null, { status: 503 });
    if (existing.data) break;
  }
  return ok();
}
