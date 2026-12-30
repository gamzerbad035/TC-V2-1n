export { GET } from "../../paystack-settings/route";
import { POST as save } from "../../paystack-settings/route";
export async function POST(request: Request) {
  const b = await request.json();
  return save(
    new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: JSON.stringify({
        public_key: b.publicKey ?? b.public_key,
        secret_key: (b.secretKey ?? b.secret_key) || undefined,
        is_enabled: b.isEnabled ?? b.is_enabled,
        revision: b.revision,
        confirm_mode: b.confirm_mode,
      }),
    }),
  );
}
