import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
export const moneyInput = z
  .number()
  .finite()
  .positive()
  .max(100000000)
  .refine(
    (v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.000001,
    "Use at most two decimal places",
  );
export const operationInput = z.object({
  requestId: z.string().uuid(),
  amount: moneyInput,
  description: z.string().trim().max(500).default("Wallet operation"),
  memberId: z.string().uuid().optional(),
  bankCode: z
    .string()
    .regex(/^\d{3,6}$/)
    .optional(),
  accountNumber: z
    .string()
    .regex(/^\d{10}$/)
    .optional(),
});
export async function paymentSettings(org: string) {
  const { data, error } = await createAdminClient()
    .from("paystack_settings")
    .select("public_key,secret_key,is_enabled")
    .eq("organization_id", org)
    .maybeSingle();
  if (error || !data?.secret_key || !data.is_enabled)
    throw Error("Enable Paystack and save both keys in Payment settings");
  return data;
}
export async function provider(path: string, key: string, body?: unknown) {
  const r = await fetch("https://api.paystack.co/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  const data = await r.json();
  if (!r.ok || !data.status)
    throw Error("Paystack could not complete this request");
  return data.data;
}

/** A missing customer is the only safe reason to create a new one. Network and
 * authorization errors must not be treated as missing records. */
export async function findPaystackCustomer(email: string, key: string) {
  const r = await fetch(
    "https://api.paystack.co/customer/" + encodeURIComponent(email),
    {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20000),
    },
  );
  if (r.status === 404) return null;
  const result = await r.json();
  if (!r.ok || !result.status)
    throw Error(
      "Paystack customer lookup failed. Retry before creating an account.",
    );
  return result.data;
}

export async function walletMode(org: string) {
  const { data, error } = await createAdminClient()
    .from("paystack_settings")
    .select("secret_key")
    .eq("organization_id", org)
    .maybeSingle();
  if (error) throw Error("Wallet configuration is unavailable.");
  return data?.secret_key?.startsWith("sk_test_") ? "test" : "live";
}
