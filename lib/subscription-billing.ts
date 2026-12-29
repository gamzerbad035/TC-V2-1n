import { offerPrice } from "@/lib/offer-price";
import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { getSubscriptionLimits } from "@/lib/utils/subscription-access";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
import { provider } from "@/lib/cooperative-wallet";
import { siteUrl } from "@/lib/auth-input";
export function platformBillingKey() {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || !/^sk_(live|test)_[a-zA-Z0-9]+$/.test(key))
    throw Error(
      "Platform subscription checkout is not configured. Contact CoovantaOS support.",
    );
  return key;
}
export function planChange(oldPlan: string, target: SubscriptionPlan) {
  const rank = { trial: 0, basic: 1, standard: 2, premium: 3 };
  const old = SUBSCRIPTION_PLANS[oldPlan as SubscriptionPlan];
  const selected = SUBSCRIPTION_PLANS[target];
  return !old || rank[selected.tier] > rank[old.tier]
    ? "upgrade"
    : rank[selected.tier] < rank[old.tier]
      ? "downgrade"
      : "renewal";
}
export async function billingUsage(org: string) {
  const { data, error } = await createAdminClient().rpc(
    "cooperative_member_usage",
    { p_org: org },
  );
  if (error || !data?.[0])
    throw Error("Subscription usage could not be loaded. Retry before paying.");
  return data[0];
}
export async function createSubscriptionQuote(
  actor: { userId: string; organizationId: string },
  target: string,
  purpose: "subscription" | "registration" = "subscription",
  promoCode = "",
  expected?: number,
  replacesInvoiceId?:string,
) {
  if (!Object.hasOwn(SUBSCRIPTION_PLANS, target) || target === "trial")
    throw Error("Choose a paid subscription plan");
  const key = platformBillingKey(),
    db = createAdminClient(),
    plan = SUBSCRIPTION_PLANS[target as SubscriptionPlan];
  const [{ data: org, error }, usage] = await Promise.all([
    db
      .from("organizations")
      .select(
        "subscription_plan,subscription_status,subscription_end_date,scheduled_subscription_plan",
      )
      .eq("id", actor.organizationId)
      .single(),
    billingUsage(actor.organizationId),
  ]);
  if (error || !org) throw Error("Subscription could not be loaded");
  if (["paused", "suspended", "cancelled"].includes(org.subscription_status))
    throw Error(
      "Contact CoovantaOS support to restore this subscription before making payment.",
    );
  if (org.scheduled_subscription_plan)
    throw Error(
      "A paid plan change is already scheduled. Contact support before changing it.",
    );
  if (
    (plan.maxMembers !== null &&
      Number(usage.total_members) > plan.maxMembers) ||
    (plan.maxAdmins !== null && Number(usage.admin_count) > plan.maxAdmins)
  )
    throw Error(
      "Current member or administrator usage exceeds this plan. Choose a plan that covers your existing accounts.",
    );
  const id = randomUUID(),
    kind = planChange(org.subscription_plan, target as SubscriptionPlan),
    active =
      ["active", "trial"].includes(org.subscription_status) &&
      Date.parse(org.subscription_end_date) > Date.now();
  const effectiveStart =
    kind === "downgrade" && active
      ? org.subscription_end_date
      : new Date().toISOString();
  const price = await offerPrice(
    target as SubscriptionPlan,
    purpose,
    promoCode,
  );
  if (expected !== undefined && price.amount_kobo !== expected)
    throw Error(
      "The price has changed. Please review the current total before checkout.",
    );
  const invoice = {
    ...(purpose==="registration"&&replacesInvoiceId?{replaces_invoice_id:replacesInvoiceId}:{}),
    id,
    purpose,
    organization_id: actor.organizationId,
    created_by: actor.userId,
    reference: "TCPLAN-" + id,
    target_plan: target,
    old_plan: org.subscription_plan,
    old_status: org.subscription_status,
    old_end_date: org.subscription_end_date,
    ...price,
    duration_days: plan.durationDays,
    max_members: plan.maxMembers,
    max_admins: plan.maxAdmins,
    change_type: kind,
    mode: key.startsWith("sk_test_") ? "test" : "live",
  };
  const saved = await db
    .from("cooperative_subscription_invoices")
    .insert(invoice);
  if(saved.error?.code==="23505"&&replacesInvoiceId) throw Error("Another checkout already replaced this quote. Use Track application to reopen the latest payment.");
  if (saved.error) throw Error("Payment quote could not be saved");
  const currentLimits = getSubscriptionLimits(
      org.subscription_plan as SubscriptionPlan,
    ),
    nextLimits = getSubscriptionLimits(target as SubscriptionPlan);
  const capabilityLabels = {
    hasAdvancedReporting: "Advanced reports",
    hasSMSNotifications: "SMS notifications",
    hasRoleBasedAccess: "Staff roles and permissions",
    hasDataExport: "Data export",
    hasMultiBranch: "Multiple branches",
    hasAPIAccess: "API access",
    hasCustomBranding: "Custom branding",
    hasDedicatedManager: "Dedicated account manager",
  } as const;
  const lostFeatures: string[] = Object.entries(capabilityLabels)
    .filter(
      ([key]) =>
        currentLimits[key as keyof typeof currentLimits] === true &&
        nextLimits[key as keyof typeof nextLimits] !== true,
    )
    .map(([, label]) => label);
  if (
    ["standard", "premium"].includes(
      SUBSCRIPTION_PLANS[org.subscription_plan as SubscriptionPlan]?.tier,
    ) &&
    plan.tier === "basic"
  )
    lostFeatures.push("Member dashboard announcements");
  return {
    ...invoice,
    lostFeatures,
    effectiveStart,
    usage,
    features: plan.features,
    message:
      kind === "downgrade" && active
        ? "Your current features remain available until the paid term ends. The paid lower plan starts then."
        : "Payment activates the selected plan immediately. A full new term is added to any remaining paid time. There is no prorated discount.",
  };
}
export async function startSubscriptionCheckout(
  actor: { userId: string; organizationId: string; email: string },
  id: string,
  callbackUrl?: string,
) {
  const db = createAdminClient(),
    { data: i, error } = await db
      .from("cooperative_subscription_invoices")
      .select("*")
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .eq("created_by", actor.userId)
      .maybeSingle();
  if (error || !i) throw Error("Payment quote not found");
  const resume = i.status === "pending" && !!i.authorization_url;
  if ((!resume && i.status !== "draft") || !(Date.parse(i.expires_at) > Date.now()))
    throw Error(
      "This quote expired or was already submitted. Refresh its payment status before starting another payment.",
    );
  const key = platformBillingKey();
  if (i.mode !== (key.startsWith("sk_test_") ? "test" : "live"))
    throw Error("Payment mode changed. Request a fresh quote.");
  const { data: org } = await db
    .from("organizations")
    .select(
      "subscription_plan,subscription_end_date,scheduled_subscription_plan",
    )
    .eq("id", actor.organizationId)
    .single();
  if (
    !org ||
    org.subscription_plan !== i.old_plan ||
    org.subscription_end_date !== i.old_end_date ||
    org.scheduled_subscription_plan
  )
    throw Error("Your subscription changed. Request a fresh quote.");
  if (resume) {
    const url = new URL(i.authorization_url);
    if(url.protocol!=="https:"||url.hostname!=="checkout.paystack.com") throw Error("Invalid checkout destination");
    return {authorization_url:url.href,reference:i.reference};
  }
  const claimed = await db
    .from("cooperative_subscription_invoices")
    .update({ status: "pending" })
    .eq("id", i.id)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();
  if (claimed.error || !claimed.data)
    throw Error("Checkout is already starting. Refresh payment status.");
  const d = await provider("transaction/initialize", key, {
    email: actor.email,
    amount: Number(i.amount_kobo),
    reference: i.reference,
    currency: "NGN",
    callback_url:
      callbackUrl ||
      (await cooperativePortalUrl(
        actor.organizationId,
        "/auth/cooperative/subscription",
      )),
    metadata: {
      payment_type: "cooperative_subscription",
      organization_id: i.organization_id,
      invoice_id: i.id,
      plan: i.target_plan,
    },
  });
  const url = new URL(d.authorization_url);
  if (url.protocol !== "https:" || url.hostname !== "checkout.paystack.com")
    throw Error("Invalid checkout destination");
  const saved = await db
    .from("cooperative_subscription_invoices")
    .update({ authorization_url: url.href })
    .eq("id", i.id);
  if (saved.error)
    throw Error(
      "Checkout was prepared but could not be saved. Keep the payment reference and refresh its status.",
    );
  return { authorization_url: url.href, reference: i.reference };
}
export async function verifySubscriptionPayment(
  reference: string,
  org?: string,
) {
  if (!/^TCPLAN-[a-f0-9-]{36}$/i.test(reference))
    throw Error("Unknown subscription payment reference");
  const db = createAdminClient();
  let q = db
    .from("cooperative_subscription_invoices")
    .select("*")
    .eq("reference", reference);
  if (org) q = q.eq("organization_id", org);
  const { data: current, error } = await q.maybeSingle();
  if (error || (!current && org)) throw Error("Subscription payment not found");
  // Signed webhooks may arrive after an expired registration was removed.
  const i = current ?? (await db.from("retired_cooperative_checkouts")
    .select("*").eq("reference", reference).maybeSingle()).data;
  if (!i) throw Error("Subscription payment not found");
  const key = platformBillingKey();
  let d: any;
  try {
    d = await provider(
      "transaction/verify/" + encodeURIComponent(reference),
      key,
    );
  } catch {
    throw Object.assign(
      Error("Payment verification is temporarily unavailable."),
      { code: "VERIFICATION_UNAVAILABLE" },
    );
  }
  const mode = key.startsWith("sk_test_") ? "test" : "live";
  if (d.status !== "success") {
    const unpaid = ["failed", "abandoned", "reversed"].includes(d.status);
    throw Object.assign(Error("Payment is not confirmed."), {
      code: unpaid ? "PAYMENT_UNPAID" : "PAYMENT_PROCESSING",
    });
  }
  const principal = Number(i.amount_kobo);
  // Paystack may add customer-borne fees to amount. Accept that only when
  // its server response proves the exact original requested amount and fee delta.
  const exact = Number.isSafeInteger(d.amount) && d.amount === principal;
  const withFee =
    Number.isSafeInteger(d.amount) &&
    Number.isSafeInteger(d.requested_amount) &&
    Number.isSafeInteger(d.fees) &&
    d.fees > 0 &&
    d.requested_amount === principal &&
    d.amount > principal &&
    d.amount - principal === d.fees;
  if (
    d.status !== "success" ||
    d.reference !== i.reference ||
    !Number.isSafeInteger(principal) ||
    principal <= 0 ||
    !(exact || withFee) ||
    d.currency !== "NGN" ||
    d.domain !== i.mode ||
    d.domain !== mode ||
    !d.id ||
    d.metadata?.payment_type !== "cooperative_subscription" ||
    d.metadata?.organization_id !== i.organization_id ||
    d.metadata?.invoice_id !== i.id ||
    d.metadata?.plan !== i.target_plan
  )
    throw Object.assign(
      Error(
        "Payment is not confirmed or does not match the saved subscription invoice",
      ),
      { code: "PAYMENT_REVIEW_REQUIRED" },
    );
  if (!current) {
    const receipt = await db.from("retired_cooperative_checkouts")
      .update({ provider_id: String(d.id), paid_at: d.paid_at || d.paidAt || new Date().toISOString(), review_required: true })
      .eq("id", i.id).is("provider_id", null);
    if (receipt.error) throw Error("Payment review could not be saved");
    return { success: true, reviewRequired: true };
  }
  const result = await db.rpc("settle_cooperative_subscription", {
    p_reference: i.reference,
    p_provider: String(d.id),
    p_amount: principal,
    p_currency: d.currency,
    p_mode: d.domain,
  });
  if (result.error)
    throw Object.assign(
      Error(
        "Payment verified but subscription could not be saved. Retry this reference; do not pay again.",
      ),
      { code: "PAYMENT_SAVE_PENDING" },
    );
  if (
    i.purpose === "registration" &&
    result.data?.success &&
    result.data?.awaitingApproval &&
    !result.data.reviewRequired
  ) {
    // A mail outage must never turn a settled payment into a failed checkout.
    try {
      const { sendConfirmedRegistration } =
        await import("@/lib/cooperative-registration-notifications");
      await sendConfirmedRegistration(i.organization_id);
    } catch {
      console.error("Registration confirmation email unavailable");
    }
  }
  if (
    i.purpose === "subscription" &&
    mode === "live" &&
    result.data?.success &&
    !result.data.reviewRequired
  ) {
    try {
      const { primaryRegistrationEmail } =
        await import("@/lib/cooperative-registration-notifications");
      const { sendTrackedNotification } =
        await import("@/lib/notification-email");
      const email = await primaryRegistrationEmail(i.organization_id);
      if (email)
        await sendTrackedNotification({
          key: "receipt:" + i.reference,
          org: i.organization_id,
          email,
          event: "subscription.receipt",
          title: "Your CoovantaOS payment receipt",
          paragraphs: [
            "We received your subscription payment for " +
              SUBSCRIPTION_PLANS[i.target_plan as SubscriptionPlan].name +
              ".",
            "Subscription amount · ₦" +
              (principal / 100).toLocaleString("en-NG"),
            "Reference · " + i.reference,
            "View your payment history in the Subscription section of your cooperative workspace.",
          ],
        });
    } catch {
      console.error("Subscription receipt unavailable");
    }
  }
  return result.data;
}
