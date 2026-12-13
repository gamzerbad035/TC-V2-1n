"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/auth/auth-layout";
export default function RegistrationStatus() {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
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
    }
  }
  const paid =
    data?.invoice?.status === "completed" && data.invoice.mode === "live";
  const trial = data?.organization?.subscription_plan === "trial";
  const approved = data?.organization?.status === "active";
  const trialEnd = trial && approved && data.organization.subscription_end_date
    ? new Date(data.organization.subscription_end_date)
    : null;
  const expired = trialEnd && trialEnd.getTime() <= Date.now();
  const rejected = data?.organization?.status === "rejected";
  return (
    <AuthLayout
      title={
        approved
          ? trialEnd ? (expired ? "Your trial has ended" : "Your seven-day trial is active") : "Registration approved"
          : rejected
            ? "Registration decision"
            : paid
              ? "Payment successful"
              : data?.paymentState === "test"
                ? "Test payment successful"
                : data?.paymentState === "review_required"
                  ? "Payment under review"
                  : ["checking", "unavailable"].includes(data?.paymentState)
                    ? "Confirming your payment"
                    : "Complete your subscription"
      }
      subtitle={
        approved
          ? "Welcome to your cooperative workspace."
          : paid || trial
            ? "Thank you for choosing CoovantaOS."
            : "One final step to get started."
      }
    >
      <div className="space-y-5 text-sm text-slate-200">
        {data && (
          <>
            <div className="rounded-xl border border-white/15 bg-white/5 p-4">
              <p className="font-semibold">{data.organization.name}</p>
              <p className="mt-2 font-mono">
                {data.organization.cooperative_id}
              </p>
              {trialEnd && (
                <p className="mt-2">
                  {expired ? "Trial ended " : "Trial ends "}
                  <time dateTime={trialEnd.toISOString()}>
                    {trialEnd.toLocaleString("en-NG", {
                      timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short",
                    })} WAT
                  </time>
                </p>
              )}
              {data.invoice && (
                <p className="mt-2 break-all text-xs">
                  Payment reference: {data.invoice.reference}
                </p>
              )}
            </div>
            <p role="status" className="leading-6">
              {approved
                ? "Your account is ready. Sign in with your Cooperative ID and password."
                : rejected
                  ? `Your application was not approved. ${data.organization.rejection_reason || "Contact support for details."} ${paid ? "Your payment requires review by support; no automatic refund has been issued." : ""}`
                  : paid
                    ? "Payment received. Your application is under review. We aim to activate your account within 24–48 hours and will notify you by email."
                    : trial
                      ? "Your application has been received. We aim to activate your account within 24–48 hours and will notify you by email."
                      : data.invoice?.mode === "test" && data.invoice?.paid_at
                        ? data.billingMode === "test"
                          ? "Payment verified. Your application is awaiting background review. We will email you when your account is approved."
                          : "A test payment is recorded. Contact support with your reference before continuing."
                        : [
                              "checking",
                              "unavailable",
                              "review_required",
                            ].includes(data.paymentState)
                          ? "Your registration is saved. We’re checking the payment status."
                          : "Complete your subscription payment to submit your application."}
            </p>
            {data.verificationError && (
              <p role="alert" className="text-amber-200">
                {data.verificationError}
              </p>
            )}
            {!paid &&
              !trial &&
              !approved &&
              !rejected &&
              !data.invoice?.paid_at &&
              data.paymentState === "unpaid" && (
                <Button onClick={pay} disabled={busy} className="w-full">
                  {busy ? "Preparing checkout…" : "Continue to payment"}
                </Button>
              )}
            {approved && (
              <Button asChild className="w-full">
                <Link href={data.organization.portal_subdomain ? `https://${data.organization.portal_subdomain}.coovantaos.com.ng/login` : "/find-cooperative"}>Sign in</Link>
              </Button>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-red-200">
            {error}
          </p>
        )}
        <Button
          variant="outline"
          className="w-full"
          onClick={refresh}
          disabled={busy}
        >
          {busy ? "Checking status…" : "Check status"}
        </Button>
        <p className="text-xs leading-5 text-slate-400">
          Need assistance?{" "}
          <a href="mailto:info@coovantaos.com.ng" className="underline">
            Contact support
          </a>
          .
        </p>
      </div>
    </AuthLayout>
  );
}
