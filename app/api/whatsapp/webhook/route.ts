import { createHmac, timingSafeEqual } from "node:crypto"
import { z } from "zod"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

const messageSchema = z.object({
  id: z.string().min(1).max(512),
  from: z.string().regex(/^\d{5,20}$/),
  timestamp: z.string().regex(/^\d{1,12}$/),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  interactive: z.object({
    list_reply: z.object({ id: z.string() }).optional(),
    button_reply: z.object({ id: z.string() }).optional(),
  }).optional(),
})
const eventSchema = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(z.object({
    id: z.string(),
    changes: z.array(z.object({
      field: z.string(),
      value: z.object({
        metadata: z.object({ phone_number_id: z.string() }).optional(),
        messages: z.array(z.unknown()).optional(),
      }),
    })),
  })),
})
type Message = z.infer<typeof messageSchema>
const options = [
  { id: "about", title: "About CoovantaOS" },
  { id: "register", title: "Register a cooperative" },
  { id: "pricing", title: "Pricing & subscription" },
  { id: "demo", title: "Request a demo" },
  { id: "support", title: "Technical support" },
  { id: "human", title: "Speak to our team" },
]
const answers: Record<string, string> = {
  about: "CoovantaOS helps cooperative societies manage members, savings, loans and administrative operations. Learn more: https://coovantaos.com.ng/",
  register: "To register your cooperative, visit https://coovantaos.com.ng/ and select the registration option.",
  pricing: "View current subscription plans at https://coovantaos.com.ng/pricing.",
  demo: "To request a demonstration, email info@coovantaos.com.ng or visit https://coovantaos.com.ng/contact.",
  support: "For technical support, email info@coovantaos.com.ng or use https://coovantaos.com.ng/contact. Please do not send passwords, OTPs or banking credentials.",
  human: "To reach our team, email info@coovantaos.com.ng or use https://coovantaos.com.ng/contact. This automated chat does not yet connect to a live agent.",
}
function response(body: string, status = 200) {
  return new Response(body, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } })
}
function safeEqual(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}
function publicHost(request: Request) {
  return ["coovantaos.com.ng", "www.coovantaos.com.ng"].includes((request.headers.get("host") || new URL(request.url).host).toLowerCase())
}
export async function GET(request: Request) {
  if (!publicHost(request)) return response("Not found", 404)
  const query = new URL(request.url).searchParams
  const token = process.env.WHATSAPP_VERIFY_TOKEN
  const challenge = query.get("hub.challenge")
  if (!token) return response("Not configured", 503)
  if (query.get("hub.mode") !== "subscribe" || challenge === null ||
      !safeEqual(query.get("hub.verify_token") || "", token)) return response("Forbidden", 403)
  return response(challenge)
}
function buildReply(message: Message) {
  const selection = message.interactive?.list_reply?.id || message.interactive?.button_reply?.id ||
    message.text?.body.trim().toLowerCase() || ""
  const aliases: Record<string, string> = { "1": "about", "2": "register", "3": "pricing", "4": "demo", "5": "support", "6": "human", price: "pricing", help: "support", agent: "human" }
  const key = Object.hasOwn(aliases, selection) ? aliases[selection] : selection
  if (["stop", "unsubscribe"].includes(selection)) return { type: "text", text: { body: "Understood. This service does not send unsolicited messages. You can contact us again whenever you need assistance." } }
  if (Object.hasOwn(answers, key)) return { type: "text", text: { body: answers[key] + "\n\nSend MENU to see all options.", preview_url: false } }
  return {
    type: "interactive",
    interactive: {
      type: "list",
      header: { type: "text", text: "CoovantaOS" },
      body: { text: "Welcome to CoovantaOS. How may we assist you today?" },
      footer: { text: "Automated customer support" },
      action: { button: "Main menu", sections: [{ title: "Customer services", rows: options }] },
    },
  }
}
export async function POST(request: Request) {
  if (!publicHost(request)) return response("Not found", 404)
  const secret = process.env.META_APP_SECRET
  if (!secret) return response("Not configured", 503)
  const signature = request.headers.get("x-hub-signature-256") || ""
  if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return response("Forbidden", 403)
  const raw = Buffer.from(await request.arrayBuffer())
  if (raw.length > 4 * 1024 * 1024) return response("Payload too large", 413)
  const expected = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex")
  if (!safeEqual(signature, expected)) return response("Forbidden", 403)
  let event: z.infer<typeof eventSchema>
  try {
    const parsed = eventSchema.safeParse(JSON.parse(raw.toString("utf8")))
    if (!parsed.success) return response("Ignored")
    event = parsed.data
  } catch { return response("Invalid JSON", 400) }
  // Production sends are explicitly opt-in. Signed test events can be acknowledged safely.
  if (process.env.WHATSAPP_AUTOMATION_ENABLED !== "true") return response("OK")
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID
  const accountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID
  const version = process.env.WHATSAPP_GRAPH_API_VERSION
  if (!accessToken || !phoneId || !/^\d+$/.test(phoneId) || !accountId || !version || !/^v\d+\.\d+$/.test(version)) return response("Not configured", 503)
  const messages: Message[] = []
  for (const entry of event.entry) {
    if (entry.id !== accountId) continue
    for (const change of entry.changes) {
      if (change.field !== "messages" || change.value.metadata?.phone_number_id !== phoneId) continue
      for (const item of change.value.messages || []) {
        const parsed = messageSchema.safeParse(item)
        if (!parsed.success) continue
        const message = parsed.data
        const age = Date.now() / 1000 - Number(message.timestamp)
        if (age < -300 || age >= 23 * 3600 + 55 * 60) continue
        if (message.type !== "text" && message.type !== "interactive") continue
        messages.push(message)
      }
    }
  }
  if (!messages.length) return response("OK")
  const db = createAdminClient()
  // Claim each message before sending. No automatic retries after an ambiguous send:
  // this avoids duplicate customer replies when Meta redelivers a webhook.
  const start = Date.now()
  for (const message of messages) {
    if (Date.now() - start > 40000) return response("Retry remaining events", 503)
    const { error: claimError } = await db.from("whatsapp_webhook_receipts").insert({ message_id: message.id, state: "claimed" })
    if (claimError?.code === "23505") continue
    if (claimError) { console.error("WhatsApp receipt claim failed", claimError.code); return response("Retry", 503) }
    let state = "uncertain"
    try {
      const result = await fetch("https://graph.facebook.com/" + version + "/" + phoneId + "/messages", {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: message.from, ...buildReply(message) }),
        signal: AbortSignal.timeout(8000),
      })
      if (result.ok) state = "accepted"
      else {
        state = result.status >= 500 ? "uncertain" : "rejected"
        console.error("WhatsApp send not accepted", result.status)
      }
    } catch { console.error("WhatsApp send outcome uncertain") }
    const { error: updateError } = await db.from("whatsapp_webhook_receipts").update({ state, updated_at: new Date().toISOString() }).eq("message_id", message.id)
    if (updateError) console.error("WhatsApp receipt update failed", updateError.code)
  }
  return response("OK")
}
