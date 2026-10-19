import { createHmac, timingSafeEqual } from "node:crypto";
export function validPaystackSignature(
  body: string,
  signature: string | null,
  key: string,
) {
  if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  return timingSafeEqual(
    createHmac("sha512", key).update(body).digest(),
    Buffer.from(signature, "hex"),
  );
}
