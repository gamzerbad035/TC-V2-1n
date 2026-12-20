import "server-only";
import { createHmac } from "node:crypto";
import { metaErrorCode } from "./errors";
import { createAdminClient } from "@/lib/supabase/server";
import { phone } from "@/lib/platform-contact";
export function waConfig() {
  const line = process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    account = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "";
  const verified = !!process.env.WHATSAPP_VERIFY_TOKEN;
  const inbound =
    verified &&
    !!process.env.META_APP_SECRET &&
    /^\d+$/.test(line) &&
    /^\d+$/.test(account);
  const version = process.env.WHATSAPP_GRAPH_API_VERSION || "v27.0";
  const outbound =
    inbound &&
    !!process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
    /^v\d+\.\d+$/.test(version);
  const automatic =
    outbound && process.env.WHATSAPP_AUTOMATION_ENABLED === "true";
  return { line, account, version, verified, inbound, outbound, automatic };
}
export const lineNumber = phone.replace(/\D/g, "");
type Send = {
  thread: string;
  customer: string;
  actor: string | null;
  expected: string;
  key: string;
  body: string;
  payload: object;
  photo?: { blob: Blob; caption: string };
};
export async function sendReply(input: Send) {
  const config = waConfig();
  if (!config.outbound || (!input.actor && !config.automatic))
    return { status: "disabled" };
  const db = createAdminClient();
  const { data: id, error } = await db.rpc("wa_reserve", {
    p_thread: input.thread,
    p_line: config.line,
    p_actor: input.actor,
    p_expected: input.expected,
    p_key: input.key,
    p_body: input.body,
  });
  if (error) throw Error("Could not reserve message");
  if (!id) return { status: "conflict" };
  const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
  let code: number | null = null,
    http: number | undefined;
  let status = "unknown",
    external: string | null = null;
  const proof = createHmac("sha256", process.env.META_APP_SECRET!)
    .update(token)
    .digest("hex");
  const graph =
    "https://graph.facebook.com/" + config.version + "/" + config.line;
  try {
    let payload = input.payload;
    if (input.photo) {
      // No public storage or customer-supplied links. Upload only after
      // wa_reserve checks ownership, the reply window and the send key.
      const form = new FormData();
      form.set("messaging_product", "whatsapp");
      form.set("appsecret_proof", proof);
      form.set("type", "image/jpeg");
      form.set("file", input.photo.blob, "photo.jpg");
      const upload = await fetch(graph + "/media", {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
        headers: { Authorization: "Bearer " + token },
        body: form,
      });
      const media = await upload.json().catch(() => null);
      if (
        !upload.ok ||
        typeof media?.id !== "string" ||
        !/^\d+$/.test(media.id)
      ) {
        code = metaErrorCode(media?.error?.code);
        http = upload.status;
        status = "failed";
        throw Error("Media upload rejected");
      }
      payload = {
        type: "image",
        image: {
          id: media.id,
          ...(input.photo.caption ? { caption: input.photo.caption } : {}),
        },
      };
    }
    const r = await fetch(graph + "/messages", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({
        appsecret_proof: proof,
        messaging_product: "whatsapp",
        recipient_type: "individual",
        ...(/^\d+$/.test(input.customer)
          ? { to: input.customer }
          : { recipient: input.customer }),
        ...payload,
      }),
    });
    const result = await r.json().catch(() => null);
    if (r.ok && typeof result?.messages?.[0]?.id === "string") {
      external = result.messages[0].id;
      status = "accepted";
    } else if (r.status >= 400 && r.status < 500 && r.status !== 408) {
      http = r.status;
      code = metaErrorCode(result?.error?.code);
      status = "failed";
    }
  } catch {
    /* An ambiguous response must never cause an automatic resend. */
  }
  const saved = await db
    .from("wa_messages")
    .update({ delivery: status, provider_id: external, meta_error_code: code })
    .eq("id", id);
  if (saved.error) status = "unknown";
  if (!input.actor && status !== "accepted") {
    await db
      .from("wa_threads")
      .update({ state: "waiting" })
      .eq("id", input.thread)
      .eq("state", "bot");
  }
  return { status, code, http };
}
