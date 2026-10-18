import { POST as save } from "../../paystack-settings/route"
export async function POST(request: Request) {
  const body = await request.json()
  return save(new Request(request.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ public_key: body.publicKey, secret_key: body.secretKey || undefined, is_enabled: !!body.isEnabled }) }))
}
