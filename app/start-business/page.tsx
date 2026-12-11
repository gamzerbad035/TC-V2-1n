import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { cooperativeMfaSatisfied } from "@/lib/cooperative-access";
import {
  BASE_DOMAIN,
  validCooperativeSubdomain,
  localHost,
} from "@/lib/cooperative-domain-policy";
import { currentHost } from "@/lib/tenant-host";
import { businessDatabaseConfigured } from "@/lib/business/database";
import { BusinessEmail } from "@/components/business/access";
import Link from "next/link";
import { Logo } from "@/components/landing/logo";
import { PaymentStatus } from "@/components/business/payment-status";
import { WorkspaceForm } from "@/components/business/workspace-form";
import {
  liveKey,
  settlePosPayment,
  startPosPayment,
} from "@/lib/business/signup-payment";
import { BusinessMfa } from "@/components/business/mfa";

async function identity() {
  const host = await currentHost();
  if (!localHost(host) && ![BASE_DOMAIN, "www." + BASE_DOMAIN].includes(host))
    return null;
  const native = await createClient();
  const {
    data: { user },
  } = await native.auth.getUser();
  if (!user?.email_confirmed_at) return null;
  return { user, mfa: await cooperativeMfaSatisfied(native, user) };
}
async function register(_state: string, form: FormData): Promise<string> {
  "use server";
  const owner = await identity();
  if (!owner?.mfa || !businessDatabaseConfigured())
    redirect("/start-business?issue=access");
  const name = String(form.get("name") ?? "").trim(),
    slug = String(form.get("slug") ?? "")
      .trim()
      .toLowerCase();
  if (!name || name.length > 160 || !validCooperativeSubdomain(slug))
    return "Enter a business name and valid workspace address.";
  const plan = String(form.get("plan")),
    annual = form.get("period") === "annual";
  if (!["starter", "growth"].includes(plan)) return "Choose a plan.";
  let next: string;
  try {
    liveKey();
    const { data, error } = await createAdminClient().rpc("prepare_pos_order", {
      p_owner: owner.user.id,
      p_email: owner.user.email,
      p_name: name,
      p_slug: slug,
      p_plan: plan,
      p_annual: annual,
    });
    if (error)
      return error.code === "23505"
        ? "That address was just reserved. Choose another."
        : "Unable to prepare the order. Please retry.";
    next = data.paid_at
      ? await settlePosPayment("POS-" + data.reference, owner.user.id)
      : await startPosPayment(data);
  } catch {
    return "Checkout could not finish. Refresh this page to resume your order.";
  }
  redirect(
    next.startsWith("https://") ? next : "/start-business?issue=" + next,
  );
}
async function refreshPayment() {
  "use server";
  const owner = await identity();
  if (!owner?.mfa) redirect("/start-business");
  const { data } = await createAdminClient()
    .from("pos_signup_orders")
    .select("reference")
    .eq("owner_id", owner.user.id)
    .single();
  let result = "pending";
  try {
    if (data)
      result = await settlePosPayment("POS-" + data.reference, owner.user.id);
  } catch {}
  redirect(
    result.startsWith("https://") ? result : "/start-business?issue=" + result,
  );
}
async function resumeCheckout() {
  "use server";
  const owner = await identity();
  if (!owner?.mfa) redirect("/start-business");
  const { data } = await createAdminClient()
    .from("pos_signup_orders")
    .select("*")
    .eq("owner_id", owner.user.id)
    .single();
  let url = "/start-business?issue=pending";
  if (data && !data.paid_at)
    try {
      url = await startPosPayment(data);
    } catch {}
  redirect(url);
}
export default async function Start({
  searchParams,
}: {
  searchParams: Promise<{
    issue?: string;
    expired?: string;
    reference?: string;
  }>;
}) {
  const owner = await identity(),
    q = await searchParams;
  const previous = owner?.mfa
    ? await createAdminClient()
        .from("business_portals")
        .select("name,portal_subdomain")
        .eq("owner_id", owner.user.id)
        .maybeSingle()
    : null;
  const orderResult = owner?.mfa
    ? await createAdminClient()
        .from("pos_signup_orders")
        .select("reference,name,slug,plan,annual,amount,paid_at,activated")
        .eq("owner_id", owner.user.id)
        .maybeSingle()
    : null;
  const order = orderResult?.data;
  const replaceAddress =
    !!order?.paid_at && q.issue === "address" && !previous?.data;
  const errors: Record<string, string> = {
    address:
      "Your payment is confirmed. Choose another available address to activate your workspace at no additional charge.",
    pending:
      "Payment or activation is awaiting confirmation. Check the status again.",
    taken: "That address is already reserved. Choose another.",
    name: "Use a business name and a valid address of 3–40 letters, digits or hyphens.",
    setup: "Setup could not finish. Retry with the same account.",
    access: "Business registration is unavailable.",
  };
  return (
    <main className="min-h-screen bg-muted/40 px-4 py-8 sm:px-8 lg:py-14">
      <div className="mx-auto max-w-5xl">
        <Link href="/" aria-label="CoovantaOS home" className="inline-flex">
          <Logo />
        </Link>
        <div className="mt-8 grid overflow-hidden rounded-3xl border border-border bg-background shadow-sm md:grid-cols-[0.85fr_1.15fr]">
          <aside className="bg-primary p-7 text-primary-foreground sm:p-10">
            <p className="text-sm font-semibold">Business POS</p>
            <h1 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Set up your business workspace
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-relaxed opacity-90">
              Give your team one address for sales, stock and receipts across
              your branches.
            </p>
            <ol className="mt-8 space-y-3 border-t border-current/25 pt-6 text-sm">
              <li aria-current={!owner ? "step" : undefined}>
                1. Verify your email
              </li>
              <li aria-current={owner?.mfa ? "step" : undefined}>
                2. Enter business details and choose a plan
              </li>
              <li>3. Review your address and pay</li>
            </ol>
          </aside>
          <section className="min-w-0 p-7 sm:p-10">
            <h2 className="text-2xl font-semibold tracking-tight">
              {!owner
                ? "Verify your email"
                : !owner.mfa
                  ? "Confirm your identity"
                  : previous?.data
                    ? "Your workspace"
                    : "Business details"}
            </h2>
            <p className="mb-6 mt-2 text-sm leading-relaxed text-muted-foreground">
              {!owner
                ? "We’ll send a one-time code to the email you use for your business."
                : !owner.mfa
                  ? "Enter the code from your authenticator app."
                  : previous?.data
                    ? "Continue to your existing business."
                    : "Choose a name customers recognise and an address your team can remember."}
            </p>
            {q.expired && (
              <p role="status">
                That link expired. Request a verification code to continue.
              </p>
            )}
            {q.issue && errors[q.issue] && (
              <p role="alert">{errors[q.issue]}</p>
            )}
            {!businessDatabaseConfigured() ? (
              <p>Business registration is temporarily unavailable.</p>
            ) : !owner ? (
              <BusinessEmail signup />
            ) : !owner.mfa ? (
              <BusinessMfa />
            ) : previous?.error || orderResult?.error ? (
              <p>Workspace details could not be loaded. Please refresh.</p>
            ) : previous?.data && (!order || order.activated) ? (
              <Link
                className="underline"
                href={
                  "https://" +
                  previous.data.portal_subdomain +
                  "." +
                  BASE_DOMAIN
                }
              >
                Open {previous.data.name}
              </Link>
            ) : order && !replaceAddress ? (
              <div className="grid gap-4">
                <h3 className="font-semibold">
                  {order.paid_at
                    ? "Confirming workspace activation"
                    : "Your payment status"}
                </h3>
                <p>
                  {order.name} · {order.plan} ·{" "}
                  {order.annual ? "Annual" : "Monthly"} · ₦
                  {(order.amount / 100).toLocaleString("en-NG")}
                </p>
                <p>
                  {order.slug}.{BASE_DOMAIN}
                </p>
                <PaymentStatus
                  action={refreshPayment}
                  returned={q.reference === "POS-" + order.reference}
                />
                {!order.paid_at && (
                  <form action={resumeCheckout}>
                    <button className="underline">Resume checkout</button>
                  </form>
                )}
              </div>
            ) : (
              <WorkspaceForm
                action={register}
                domain={BASE_DOMAIN}
                paidOrder={replaceAddress ? order : null}
                ownerId={owner.user.id}
              />
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
