import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { businessDatabase } from "./database";
import { platformBillingKey } from "@/lib/subscription-billing";
import { provider } from "@/lib/cooperative-wallet";
import { BASE_DOMAIN } from "@/lib/cooperative-domain-policy";
import { sendEmail } from "@/lib/email";

export function liveKey() {
  const key = platformBillingKey();
  if (!key.startsWith("sk_live_")) throw Error("Live checkout is unavailable.");
  return key;
}
export async function startPosPayment(order: any) {
  if (order.checkout_url) return order.checkout_url as string;
  const reference = "POS-" + order.reference;
  const payment = await provider("transaction/initialize", liveKey(), {
    email: order.email,
    amount: order.amount,
    currency: "NGN",
    reference,
    callback_url: "https://" + BASE_DOMAIN + "/start-business",
    metadata: { payment_type: "pos_signup", owner_id: order.owner_id },
  });
  const url = new URL(payment.authorization_url);
  if (url.origin !== "https://checkout.paystack.com")
    throw Error("Checkout unavailable.");
  const saved = await createAdminClient()
    .from("pos_signup_orders")
    .update({ checkout_url: url.href })
    .eq("reference", order.reference);
  if (saved.error) throw Error("Unable to save checkout.");
  return url.href;
}
export async function settlePosPayment(reference: string, owner?: string) {
  if (!/^POS-[a-f0-9-]{36}$/i.test(reference))
    throw Error("Invalid reference.");
  const db = createAdminClient();
  let query = db
    .from("pos_signup_orders")
    .select("*")
    .eq("reference", reference.slice(4));
  if (owner) query = query.eq("owner_id", owner);
  const { data: o, error } = await query.single();
  if (error || !o) throw Error("Order unavailable.");
  if (!o.paid_at) {
    const p = await provider(
      "transaction/verify/" + encodeURIComponent(reference),
      liveKey(),
    );
    if (p.status !== "success") return "pending";
    const exact =
      p.amount === o.amount ||
      (p.requested_amount === o.amount &&
        Number.isSafeInteger(p.fees) &&
        p.fees > 0 &&
        p.amount === o.amount + p.fees);
    if (
      !exact ||
      p.domain !== "live" ||
      p.currency !== "NGN" ||
      p.reference !== reference ||
      p.metadata?.payment_type !== "pos_signup" ||
      p.metadata?.owner_id !== o.owner_id ||
      !p.id ||
      !Number.isFinite(Date.parse(p.paid_at))
    )
      throw Error("Payment requires review.");
    const save = await db
      .from("pos_signup_orders")
      .update({ paid_at: p.paid_at, provider_id: String(p.id) })
      .eq("reference", o.reference)
      .is("paid_at", null);
    if (save.error) throw Error("Payment confirmation unavailable.");
    o.paid_at = p.paid_at;
  }
  const portal = await db.rpc("claim_paid_pos_portal", { p_owner: o.owner_id });
  if (portal.error?.code === "23505") return "address";
  if (portal.error) throw Error("Activation pending.");
  if (!o.activated) {
    const activation = await businessDatabase().rpc("activate_paid_pos", {
      p_org: portal.data.id,
      p_owner: o.owner_id,
      p_plan: o.plan,
      p_paid: o.paid_at,
      p_annual: o.annual,
    });
    if (activation.error) throw Error("Activation pending.");
    if (
      (
        await db
          .from("pos_signup_orders")
          .update({ activated: true })
          .eq("reference", o.reference)
      ).error
    )
      throw Error("Activation pending.");
  }
  const url = "https://" + portal.data.portal_subdomain + "." + BASE_DOMAIN;
  if (!o.notified) {
    const receipt = await sendEmail({
      to: o.email,
      idempotencyKey: "pos-receipt-" + o.reference,
      subject: "Your CoovantaOS Business POS receipt",
      html: `<p>Your ${o.plan} ${o.annual ? "annual" : "monthly"} subscription is active. Amount paid: ₦${(o.amount / 100).toLocaleString("en-NG")}. Reference: ${reference}.</p><p><a href="${url}">Open your POS workspace</a></p>`,
    });
    if (receipt.success)
      await db
        .from("pos_signup_orders")
        .update({ notified: true })
        .eq("reference", o.reference);
  }
  return url;
}
