import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { currentPricing } from "@/lib/pricing-server";
import { intent, responseFor } from "@/lib/whatsapp/menu";
import { metaErrorCode } from "@/lib/whatsapp/errors";
import { lineNumber, sendReply, waConfig } from "@/lib/whatsapp/server";

export const runtime = "nodejs";
export const maxDuration = 60;
const respond = (status: number, text = "") =>
  new Response(text, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "text/plain",
    },
  });
const equal = (a: string, b: string) => {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
function publicHost(req: Request) {
  const host = (req.headers.get("host") || new URL(req.url).host).toLowerCase();
  return host === "coovantaos.com.ng" || host === "www.coovantaos.com.ng";
}
export function GET(req: Request) {
  if (!publicHost(req)) return respond(404);
  const query = new URL(req.url).searchParams,
    token = process.env.WHATSAPP_VERIFY_TOKEN,
    challenge = query.get("hub.challenge");
  if (
    !token ||
    query.get("hub.mode") !== "subscribe" ||
    !challenge ||
    !equal(query.get("hub.verify_token") || "", token)
  )
    return respond(403);
  return respond(200, challenge);
}
type Message = {
  id?: string;
  from?: string;
  from_user_id?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  interactive?: {
    list_reply?: { id?: string; title?: string };
    button_reply?: { id?: string; title?: string };
  };
  button?: { text?: string };
};
type Value = {
  messaging_product?: string;
  metadata?: { phone_number_id?: string; display_phone_number?: string };
  contacts?: {
    wa_id?: string;
    user_id?: string;
    profile?: { name?: string };
  }[];
  messages?: Message[];
  statuses?: { id?: string; status?: string; errors?: { code?: unknown }[] }[];
};
const prior: Record<string, string[]> = {
  sent: ["pending", "accepted", "unknown"],
  delivered: ["pending", "unknown", "accepted", "sent"],
  read: ["pending", "unknown", "accepted", "sent", "delivered"],
  failed: ["pending", "unknown", "accepted", "sent"],
};
function clean(s: string) {
  return s
    .replace(
      /[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,
      "",
    )
    .trim();
}
async function change(value: Value, config: ReturnType<typeof waConfig>) {
  if (
    value.messaging_product !== "whatsapp" ||
    value.metadata?.phone_number_id !== config.line ||
    value.metadata.display_phone_number?.replace(/\D/g, "") !== lineNumber
  )
    return;
  const db = createAdminClient();
  for (const s of value.statuses || []) {
    if (!s.id || !s.status || !Object.hasOwn(prior, s.status)) continue;
    const updated = await db
      .from("wa_messages")
      .update({
        delivery: s.status,
        ...(s.status === "failed"
          ? { meta_error_code: metaErrorCode(s.errors?.[0]?.code) }
          : {}),
      })
      .eq("provider_id", s.id)
      .neq("sender", "customer")
      .in("delivery", prior[s.status])
      .select("thread_id,sender")
      .maybeSingle();
    if (updated.error) throw Error();
    if (s.status === "failed" && updated.data?.sender === "assistant") {
      const flagged = await db
        .from("wa_threads")
        .update({ state: "waiting" })
        .eq("id", updated.data.thread_id)
        .eq("state", "bot");
      if (flagged.error) throw Error();
    }
  }
  for (const m of value.messages || []) {
    const customer = m.from_user_id || m.from || "";
    const ts = Number(m.timestamp) * 1000;
    if (
      !/^(?:[0-9]{6,16}|[A-Z]{2}\.[a-zA-Z0-9._-]{1,128})$/.test(customer) ||
      !m.id ||
      m.id.length > 512 ||
      !Number.isSafeInteger(ts) ||
      ts <= 0 ||
      ts > Date.now() + 60000 ||
      ["reaction", "system"].includes(m.type || "")
    )
      continue;
    const selected = m.interactive?.list_reply || m.interactive?.button_reply;
    const text = clean(m.text?.body || m.button?.text || selected?.title || "");
    const body = (text || "[Attachment or unsupported message]").slice(0, 4096);
    const topic = intent(selected?.id || body);
    const profile = value.contacts?.find(
      (c) => c.user_id === customer || c.wa_id === customer,
    );
    // Never infer a phone from a scoped ID or a shared contact card.
    const sender = m.from || profile?.wa_id;
    const replyPhone =
      m.from_user_id &&
      sender &&
      /^\d{6,16}$/.test(sender) &&
      (!profile?.wa_id || profile.wa_id === sender)
        ? sender
        : null;
    const { data, error } = await db.rpc("wa_receive", {
      p_reply_phone: replyPhone,
      p_line: config.line,
      p_customer: customer,
      p_name:
        clean(profile?.profile?.name || "").slice(0, 100) ||
        "WhatsApp customer",
      p_time: new Date(Math.min(ts, Date.now())).toISOString(),
      p_wamid: m.id,
      p_body: body,
      p_intent: topic,
      p_auto: config.automatic,
    });
    if (error) throw Error();
    if (!data) continue;
    const prices =
      topic === "pricing"
        ? await currentPricing()
            .then((r) => r.prices)
            .catch(() => undefined)
        : undefined;
    const reply = responseFor(
      topic,
      prices,
      !selected && m.type === "text" ? text : "",
      profile?.profile?.name,
    );
    if (!reply) continue;
    const destination = {
      thread: data.thread,
      customer: replyPhone || customer,
      actor: null,
      expected: data.state,
    };
    const sent = await sendReply({
      ...destination,
      key: "auto:" + m.id,
      body: reply.body,
      payload: reply.payload,
    });
    // Reserve separately so a takeover or STOP between sends suppresses the list.
    if (sent.status === "accepted" && "followUp" in reply && reply.followUp) {
      await sendReply({
        ...destination,
        key: "auto-menu:" + m.id,
        ...reply.followUp,
      });
    }
  }
}
export async function POST(req: Request) {
  if (!publicHost(req)) return respond(404);
  const config = waConfig(),
    secret = process.env.META_APP_SECRET;
  if (!config.inbound || !secret) return respond(503);
  const sig = req.headers.get("x-hub-signature-256") || "";
  if (!/^sha256=[0-9a-f]{64}$/.test(sig)) return respond(403);
  if (Number(req.headers.get("content-length")) > 4194304) return respond(413);
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > 4194304) return respond(413);
  if (
    !equal(
      sig,
      "sha256=" + createHmac("sha256", secret).update(raw).digest("hex"),
    )
  )
    return respond(403);
  let event;
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    return respond(400);
  }
  if (
    event?.object !== "whatsapp_business_account" ||
    !Array.isArray(event.entry)
  )
    return respond(400);
  try {
    for (const entry of event.entry)
      if (entry.id === config.account)
        for (const c of entry.changes || [])
          if (c.field === "messages" && c.value) await change(c.value, config);
    return respond(200, "OK");
  } catch {
    return respond(503);
  }
}
