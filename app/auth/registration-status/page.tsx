"use client";
import { mailboxes } from "@/lib/platform-contact";
import { PublicHelp } from "@/components/support/public-help";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/landing/logo";
import { AppLoading } from "@/components/shared/page-loading";
import {
  ArrowLeft,
  CheckCircle2,
  CircleAlert,
  Clock3,
  CreditCard,
  RefreshCw,
  FlaskConical,
} from "lucide-react";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
export default function RegistrationStatus() {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const autoChecks = useRef(0);
  useEffect(() => {
    if (
      busy ||
      !["checking", "unavailable"].includes(data?.paymentState) ||
      autoChecks.current >= 6
    )
      return;
    const timer = setTimeout(() => {
      autoChecks.current++;
      void refresh();
    }, 4000);
    return () => clearTimeout(timer);
  }, [data?.paymentState, busy]);
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const reference =
        new URL(location.href).searchParams.get("reference") ||
        new URL(location.href).searchParams.get("trxref");
      const response = await fetch(
        "/api/cooperative/onboarding" +
          (reference ? "?reference=" + encodeURIComponent(reference) : ""),
        { cache: "no-store" },
      );
      const value = await response.json();
      if (!response.ok) throw Error(value.error);
      setData(value);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function pay() {
    setPaying(true);
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/cooperative/onboarding", { method: "POST" }),
        d = await r.json();
      if (!r.ok) throw Error(d.error);
      if (d.authorization_url) {
        const url = new URL(d.authorization_url);
        if (
          url.protocol !== "https:" ||
          url.hostname !== "checkout.paystack.com"
        )
          throw Error("Invalid checkout destination");
        location.assign(url.href);
      } else await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please retry.");
    } finally {
      setBusy(false);
      setPaying(false);
    }
  }
  const paid =
    data?.invoice?.status === "completed" && data.invoice.mode === "live";
  const trial = data?.organization?.subscription_plan === "trial";
  const approved = data?.organization?.status === "active";
  const trialEnd =
    trial && approved && data.organization.subscription_end_date
      ? new Date(data.organization.subscription_end_date)
      : null;
  const expired = trialEnd && trialEnd.getTime() <= Date.now();
  const rejected = data?.organization?.status === "rejected";
  if (!data && !error)
    return <AppLoading label="Checking registration status" />;
  const org = data?.organization;
  const invoice = data?.invoice;
  const plan = SUBSCRIPTION_PLANS[org?.subscription_plan as SubscriptionPlan];
  const test =
    invoice?.mode === "test" && invoice.status === "test" && !!invoice.paid_at;
  const testReview = test && data.billingMode === "test";
  const canPay =
    !!org &&
    org.status === "pending" &&
    !trial &&
    !paid &&
    !invoice?.paid_at &&
    data.paymentState === "unpaid";
  function status() {
    if (!org)
      return {
        title: "Registration status unavailable",
        body: "Try again or contact support with your Cooperative ID.",
        icon: CircleAlert,
      };
    if (rejected)
      return {
        title: "Application not approved",
        icon: CircleAlert,
        body:
          (org.rejection_reason || "Contact support for more information.") +
          (paid
            ? " Support will review your payment separately. No automatic refund has been issued."
            : ""),
      };
    if (expired)
      return {
        title: "Your trial has ended",
        body: "Sign in to choose a subscription plan for your cooperative.",
        icon: Clock3,
      };
    if (approved)
      return {
        title: trial
          ? "Your seven-day trial is active"
          : "Registration approved",
        body: "Your workspace is ready. Sign in with your Cooperative ID and password.",
        icon: CheckCircle2,
      };
    if (testReview)
      return {
        title: "Test application submitted",
        body: "Your test payment was verified. No funds were collected. We’ll email you when the review is complete.",
        icon: FlaskConical,
      };
    if (test)
      return {
        title: "Test payment recorded",
        body: "This transaction was made in test mode. Contact support with your reference before making a payment.",
        icon: CircleAlert,
      };
    if (paid)
      return {
        title: "Application submitted",
        body: "We’ve confirmed your payment. We’ll review your registration and email you with a decision, usually within 24–48 hours. Your subscription starts upon approval.",
        icon: CheckCircle2,
      };
    if (trial)
      return {
        title: "Registration received",
        body: "We’ll email you when your trial is ready. No payment is required.",
        icon: Clock3,
      };
    if (canPay)
      return {
        title: "Continue to payment",
        body: "Your details are saved. We’ll submit your application for review as soon as Paystack confirms your payment.",
        icon: CreditCard,
      };
    if (data.paymentState === "review_required")
      return {
        title: "Payment needs review",
        body: "Please contact support with your payment reference before trying again.",
        icon: CircleAlert,
      };
    return {
      title: "Confirming your payment",
      body:
        data.verificationError ||
        "We’re waiting for confirmation from Paystack. Please don’t pay again.",
      icon: Clock3,
    };
  }
  const { title, body, icon: Icon } = status();
  return (
    <div data-registration="" className="min-h-dvh bg-[#f3f7fc] pb-24 text-[#092353]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <Link href="/">
            <Logo />
          </Link>
          <Link
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            href="/"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Home
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[610px] px-3 pt-7 sm:pt-12">
        <a className="mb-4 block text-sm font-medium text-blue-700" href="/auth/track-application">Recover or track an application</a>
        <section className="rounded-2xl border border-[#dfe7f3] bg-white p-5 shadow-[0_10px_36px_-16px_#113d7826] sm:p-8">
          <div className="text-center" role="status">
            <div
              className={
                "mx-auto mb-4 grid size-14 place-items-center rounded-full " +
                (Icon === CheckCircle2
                  ? "bg-emerald-50 text-emerald-700"
                  : Icon === CircleAlert
                    ? "bg-amber-50 text-amber-700"
                    : "bg-blue-50 text-primary")
              }
            >
              <Icon className="size-7" aria-hidden />
            </div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">
              {title}
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere]">
              {body}
            </p>
          </div>
          {org && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:p-5">
              <h2 className="mb-3 border-b border-slate-200 pb-3 text-base font-semibold [overflow-wrap:anywhere]">
                {org.name}
              </h2>
              <dl className="space-y-3 [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:gap-x-4 [&>div]:gap-y-1 [&_dt]:text-slate-600 [&_dd]:font-medium">
                <div>
                  <dt>Cooperative ID</dt>
                  <dd className="select-all font-mono">{org.cooperative_id}</dd>
                </div>
                {plan && (
                  <div>
                    <dt>Plan</dt>
                    <dd>{plan.name.replace(" - ", " · ")}</dd>
                  </div>
                )}
                {trialEnd && (
                  <div>
                    <dt>{expired ? "Trial ended" : "Trial ends"}</dt>
                    <dd>
                      <time dateTime={trialEnd.toISOString()}>
                        {trialEnd.toLocaleString("en-NG", {
                          timeZone: "Africa/Lagos",
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}{" "}
                        WAT
                      </time>
                    </dd>
                  </div>
                )}
                {invoice && (
                  <>
                    <div>
                      <dt>{test ? "Test amount" : "Subscription fee"}</dt>
                      <dd>
                        {new Intl.NumberFormat("en-NG", {
                          style: "currency",
                          currency: "NGN",
                          minimumFractionDigits: 0,
                        }).format(Number(invoice.amount_kobo) / 100)}
                      </dd>
                    </div>
                    {invoice.reference && (
                      <div className="flex-col">
                        <dt>Payment reference</dt>
                        <dd className="select-all font-mono text-xs leading-5 [overflow-wrap:anywhere]">
                          {invoice.reference}
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
            </div>
          )}
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"
            >
              {error}
            </p>
          )}
          <div className="mt-6 grid gap-3">
            {canPay && (
              <Button onClick={pay} disabled={busy} className="h-11 w-full">
                {paying ? "Preparing checkout…" : "Continue to payment"}
              </Button>
            )}
            {approved && (
              <Button asChild className="h-11 w-full">
                <Link
                  href={
                    org.portal_subdomain
                      ? `https://${org.portal_subdomain}.coovantaos.com.ng/login`
                      : "/find-cooperative"
                  }
                >
                  Sign in
                </Link>
              </Button>
            )}
            {!approved && !rejected && (
              <Button
                variant={canPay ? "outline" : "default"}
                className={
                  "h-11 w-full font-semibold " +
                  (canPay
                    ? "border-blue-200 bg-white text-primary hover:bg-blue-50"
                    : "bg-[#0055e7] text-white hover:bg-[#0046c5]")
                }
                onClick={refresh}
                disabled={busy}
              >
                <RefreshCw
                  className={busy && !paying ? "motion-safe:animate-spin" : ""}
                  aria-hidden
                />
                {busy && !paying ? "Checking status…" : "Check status"}
              </Button>
            )}
          </div>
        </section>
        <p className="mt-5 text-center text-sm text-slate-600">
          Need assistance?{" "}
          <a
            href={`mailto:${mailboxes.support.email}`}
            className="font-medium text-primary hover:underline"
          >
            Contact support
          </a>
        </p>
        <PublicHelp inline />
      </main>
    </div>
  );
}
