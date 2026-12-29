import { readAuthCookie, writeAuthCookie, clearAuthCookie } from "@/lib/auth-cookie-options";
import { allowAuthRequest } from "@/lib/auth-actions";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";
import {
  createSubscriptionQuote,
  startSubscriptionCheckout,
  verifySubscriptionPayment,
} from "@/lib/subscription-billing";
import { siteUrl } from "@/lib/auth-input";
export const ONBOARDING_COOKIE = "trustcoop_registration";
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export async function beginCooperativeOnboarding(
  actor: { userId: string; organizationId: string; email: string },
  plan: string,
  callbackOrigin?: string,promoCode="",expected?:number,
) {
  await restoreRegistrationSession(actor);
  if (plan === "trial") return { statusUrl: "/auth/registration-status" };
  return await continueCooperativeOnboarding(callbackOrigin,promoCode,expected);
}
export async function restoreRegistrationSession(actor:{organizationId:string;userId:string}, invoiceId?:string) {
  const token = randomBytes(32).toString("hex"),
    db = createAdminClient();
  const { error } = await db.from("cooperative_onboarding_sessions").insert({
    ...(invoiceId && {invoice_id:invoiceId}),
    token_hash: hash(token),
    organization_id: actor.organizationId,
    user_id: actor.userId,
  });
  if (error)
    throw Error(
      "Registration was created, but payment setup is unavailable. Contact support with your Cooperative ID; do not register again.",
    );
  await writeAuthCookie(await cookies(), ONBOARDING_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 86400,
  });
}
export async function onboardingSession() {
  const token = (await readAuthCookie(await cookies(), ONBOARDING_COOKIE))?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const db = createAdminClient();
  const { data, error } = await db
    .from("cooperative_onboarding_sessions")
    .select("token_hash,organization_id,user_id,invoice_id,expires_at")
    .eq("token_hash", hash(token))
    .maybeSingle();
  if (error) throw Error("Registration status unavailable. Please retry.");
  if (!data || Date.parse(data.expires_at) <= Date.now()) return null;
  return data;
}
export async function continueCooperativeOnboarding(callbackOrigin?: string,promoCode="",expected?:number,unpaidReference?:string) {
  const session = await onboardingSession();
  if (!session)
    throw Error(
      "Registration session expired. Contact support with your Cooperative ID; do not register again.",
    );
  const db = createAdminClient();
  const { data: org, error } = await db
    .from("organizations")
    .select("status,subscription_plan")
    .eq("id", session.organization_id)
    .single();
  if (error || !org)
    throw Error("Registration could not be loaded. Please retry.");
  if (org.status !== "pending" || org.subscription_plan === "trial")
    return { statusUrl: "/auth/registration-status" };
  const { data: owner, error: ownerError } = await db
    .from("organization_admins")
    .select("email")
    .eq("user_id", session.user_id)
    .eq("organization_id", session.organization_id)
    .eq("is_primary", true)
    .single();
  if (ownerError || !owner)
    throw Error("Registration owner could not be verified.");
  const actor = {
    userId: session.user_id,
    organizationId: session.organization_id,
    email: owner.email,
  };
  let invoiceId = session.invoice_id;
  let expiredDraft:string|undefined;
  if(invoiceId){
    const prior=await db.from("cooperative_subscription_invoices").select("id,status,expires_at,reference,paid_at,mode,amount_kobo")
      .eq("organization_id",session.organization_id).eq("created_by",session.user_id)
      .eq("purpose","registration").eq("id",invoiceId).single();
    if(prior.error||!prior.data) throw Error("Check the registration payment before continuing.");
    const original=prior.data;
    if(original.status==="pending"&&Date.parse(original.expires_at)<=Date.now()&&(!unpaidReference||unpaidReference!==original.reference))
      throw Error("Check payment status before starting another checkout.");
    if(!original.paid_at && Date.parse(original.expires_at)<=Date.now() &&
        (original.status==="draft" || (original.status==="pending" && unpaidReference && unpaidReference===original.reference))){
      // A pending reference may only be replaced after provider verification returned PAYMENT_UNPAID.
      if(original.mode!==(process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_")?"test":"live"))
        throw Error("Payment mode changed. Contact account support before continuing.");
      expected=Number(original.amount_kobo);
      expiredDraft=original.id;
      invoiceId=null;
    }
  }
  if (!invoiceId) {
    const quote = await createSubscriptionQuote(
      actor,
      org.subscription_plan,
      "registration",promoCode,expected,expiredDraft,
    );
    invoiceId = quote.id;
    const update = db
      .from("cooperative_onboarding_sessions")
      .update({ invoice_id: invoiceId })
      .eq("token_hash", session.token_hash);
    const saved=await (expiredDraft?update.eq("invoice_id",expiredDraft):update.is("invoice_id",null))
      .select("invoice_id")
      .maybeSingle();
    if (saved.error)
      throw Error("Payment setup could not be saved. Please retry.");
    if (!saved.data) {
      const current = await onboardingSession();
      invoiceId = current?.invoice_id;
      if (!invoiceId)
        throw Error("Payment setup is in progress. Please retry.");
    }
  }
  const { data: invoice, error: invoiceError } = await db
    .from("cooperative_subscription_invoices")
    .select("status,authorization_url")
    .eq("id", invoiceId)
    .eq("organization_id", session.organization_id)
    .single();
  if (invoiceError || !invoice)
    throw Error("Payment status could not be loaded.");
  if (["completed", "test", "review_required"].includes(invoice.status))
    return { statusUrl: "/auth/registration-status" };
  return {
    ...(await startSubscriptionCheckout(
      actor,
      invoiceId,
      (callbackOrigin ? new URL(callbackOrigin).origin : siteUrl()) +
        "/auth/registration-status",
    )),
    statusUrl: "/auth/registration-status",
  };
}
export async function readCooperativeOnboarding(reference?: string) {
  const session = await onboardingSession();
  if (!session) return null;
  const db = createAdminClient();
  let invoice: any = null;
  if (session.invoice_id) {
    const result = await db
      .from("cooperative_subscription_invoices")
      .select("reference,target_plan,status,mode,amount_kobo,paid_at,result")
      .eq("id", session.invoice_id)
      .eq("organization_id", session.organization_id)
      .single();
    if (result.error) throw Error("Payment status unavailable");
    invoice = result.data;
  }
  let verificationError: string | undefined;
  let paymentState =
    invoice?.status === "completed"
      ? "verified"
      : invoice?.status === "test"
        ? "test"
        : invoice?.status === "review_required"
          ? "review_required"
          : !invoice || invoice?.status === "draft"
            ? "unpaid"
            : "checking";
  const requestedReference =
    reference ||
    (invoice?.status === "pending" ? invoice.reference : undefined);
  if (requestedReference) {
    if (!invoice || invoice.reference !== requestedReference)
      throw Error("Payment reference does not belong to this registration");
    try {
      if (!["completed", "test", "review_required"].includes(invoice.status)) {
        if (
          !(await allowAuthRequest(
            "onboarding-verify:" + session.organization_id,
            20,
          ))
        )
          throw Error("Verification rate limited");
        await verifySubscriptionPayment(
          requestedReference,
          session.organization_id,
        );
      }
      const result = await db
        .from("cooperative_subscription_invoices")
        .select("reference,target_plan,status,mode,amount_kobo,paid_at,result")
        .eq("id", session.invoice_id)
        .single();
      if (result.error) throw result.error;
      invoice = result.data;
      paymentState =
        invoice.status === "test"
          ? "test"
          : invoice.status === "review_required"
            ? "review_required"
            : "verified";
    } catch (error) {
      const code = (error as { code?: string })?.code;
      paymentState =
        code === "PAYMENT_UNPAID"
          ? "unpaid"
          : code === "PAYMENT_REVIEW_REQUIRED"
            ? "review_required"
            : code === "PAYMENT_PROCESSING"
              ? "checking"
              : "unavailable";
      verificationError =
        paymentState === "unpaid"
          ? "This payment was not completed."
          : paymentState === "review_required"
            ? "Your payment needs a review. Contact support with the reference below."
            : code === "PAYMENT_SAVE_PENDING"
              ? "Paystack has confirmed your payment. We’re updating your registration; please don’t pay again."
              : "We’re confirming your payment. Please check again shortly.";
      console.error("Registration payment verification", {
        reference: requestedReference,
        code: code || "VERIFICATION_UNAVAILABLE",
      });
    }
  }
  const { data: organization, error } = await db
    .from("organizations")
    .select(
      "name,cooperative_id,portal_subdomain,status,subscription_plan,subscription_start_date,subscription_end_date,rejection_reason",
    )
    .eq("id", session.organization_id)
    .single();
  if (error || !organization) throw Error("Registration status unavailable");
  return {
    organization,
    invoice,
    verificationError,
    paymentState,
    billingMode: process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_")
      ? "test"
      : "live",
  };
}
