import { financeHold } from "@/lib/cac-registration";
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
  if (data.secret_key.startsWith("sk_live_")) {
    const check = await createAdminClient()
      .from("organizations")
      .select("registration_type,status,approved_by")
      .eq("id", org)
      .maybeSingle();
    if (check.error || !check.data || financeHold(check.data))
      throw Error(
        "Complete cooperative verification before using live payments.",
      );
  }
  return data;
}
export class PaymentProviderError extends Error {
  constructor(
    public readonly stage: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "PaymentProviderError";
  }
}
export async function provider(
  path: string,
  key: string,
  body?: unknown,
  method?: "PUT",
) {
  const r = await fetch("https://api.paystack.co/" + path, {
    method: method || (body ? "POST" : "GET"),
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  const data = await r.json();
  if (!r.ok || !data.status)
    throw new PaymentProviderError(
      path.split(/[/?]/)[0],
      r.status,
      r.status === 401 || r.status === 403
        ? "The payment connection needs administrator review. Contact CoovantaOS support."
        : path.startsWith("dedicated_account")
          ? "The payment provider could not issue a receiving account. Platform support must check account eligibility and identity requirements."
          : "The payment provider could not complete this request. Retry or contact platform support.",
    );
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
  const result = await r.json();
  // Treat only an explicit missing-customer response as absent. Never turn
  // authentication, validation, throttling or network failures into creation.
  const missing =
    result.status === false &&
    (result.code === "not_found" ||
      /^(?:customer(?: specified)? (?:was )?not found|no customer found)[.!]?$/i.test(
        String(result.message || "").trim(),
      ));
  if ([400, 404].includes(r.status) && missing) return null;
  if (!r.ok || !result.status)
    throw new PaymentProviderError(
      "customer_lookup",
      r.status,
      "Payment customer lookup is unavailable. Retry before creating a receiving account.",
    );
  if (!result.data?.id || !result.data.customer_code)
    throw new PaymentProviderError(
      "customer_lookup",
      r.status,
      "The payment provider returned incomplete customer details. Retry account setup.",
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
