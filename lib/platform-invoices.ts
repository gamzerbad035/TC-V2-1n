import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import type { Invoice } from "./platform-billing";
export const billingMode = process.env.PAYSTACK_SECRET_KEY?.startsWith(
  "sk_test_",
)
  ? "test"
  : "live";
export async function platformInvoices(registrationOnly = true) {
  const db = createAdminClient(),
    rows: Invoice[] = [];
  for (let offset = 0; ; offset += 500) {
    let q = db
      .from("cooperative_subscription_invoices")
      .select(
        "organization_id,reference,target_plan,mode,status,provider_id,paid_at,amount_kobo,purpose,created_at,change_type,expires_at",
      )
      .eq("mode", billingMode);
    if (registrationOnly)
      q = q
        .eq("purpose", "registration")
        .eq("status", billingMode === "test" ? "test" : "completed")
        .not("paid_at", "is", null)
        .not("provider_id", "is", null);
    const { data, error } = await q
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + 499);
    if (error)
      throw Error("Invoice history is unavailable. Refresh and try again.");
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}
