import { Resend } from "resend";
import { allowAuthRequest } from "@/lib/auth-actions";
import { sendEmail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/server";
import { inboundLetter, receipt } from "@/lib/inbox-receipt";

export const runtime = "nodejs";
const response = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(req: Request) {
  const host = (req.headers.get("host") || new URL(req.url).host).toLowerCase();
  if (!["coovantaos.com.ng", "www.coovantaos.com.ng"].includes(host))
    return response(404);
  const webhookSecret = process.env.RESEND_INBOX_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || !process.env.RESEND_API_KEY) return response(503);
  const id = req.headers.get("svix-id"),
    timestamp = req.headers.get("svix-timestamp"),
    signature = req.headers.get("svix-signature");
  if (!id || !timestamp || !signature) return response(403);
  if (Number(req.headers.get("content-length")) > 1048576) return response(413);
  let event: unknown;
  try {
    const payload = await req.text();
    if (Buffer.byteLength(payload) > 1048576) return response(413);
    event = new Resend(process.env.RESEND_API_KEY).webhooks.verify({
      payload,
      webhookSecret,
      headers: { id, timestamp, signature },
    });
  } catch {
    return response(403);
  }
  const item = inboundLetter(event);
  if (!item) return response(200);
  try {
    const { data: id, error } = await createAdminClient().rpc(
      "desk_incoming",
      item.params,
    );
    if (error || !Number.isSafeInteger(id) || id < 1) return response(503);
    if (!item.acknowledge) return response(200);
    const mail = { ...item.envelope, ...receipt(item.params.p_box, id) };
    if (!(await allowAuthRequest("inbound-receipt:" + mail.to, 6)))
      return response(200);
    const result = await sendEmail(mail);
    if (!result.success) return response(503);
    console.info("Inbox acknowledgement accepted", mail.channel);
    return response(200);
  } catch {
    return response(503);
  }
}
