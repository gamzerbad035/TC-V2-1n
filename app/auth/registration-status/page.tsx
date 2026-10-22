"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/auth/auth-layout";
export default function RegistrationStatus() {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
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
  const rejected = data?.organization?.status === "rejected";
  return (
    <AuthLayout
      title={
        approved
          ? "Registration approved"
          : rejected
            ? "Registration decision"
            : paid
              ? "Payment successful"
              : "Complete your subscription"
      }
      subtitle={
        approved
          ? "Welcome to your cooperative workspace."
          : paid || trial
            ? "Thank you for choosing TrustCoop."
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
                        ? "Test payment verified. Test payments do not grant paid access. Contact support before making another payment."
                        : "Complete your subscription payment to submit your application."}
            </p>
            {data.verificationError && (
              <p role="alert" className="text-amber-200">
                We haven’t confirmed your payment yet. If you’ve paid, check
                again shortly.
              </p>
            )}
            {!paid &&
              !trial &&
              !approved &&
              !rejected &&
              !data.invoice?.paid_at && (
                <Button onClick={pay} disabled={busy} className="w-full">
                  {busy ? "Preparing checkout…" : "Continue to payment"}
                </Button>
              )}
            {approved && (
              <Button asChild className="w-full">
                <Link href="/auth/login">Sign in</Link>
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
          <a href="mailto:support@trustcoopapp.com" className="underline">
            Contact support
          </a>
          .
        </p>
      </div>
    </AuthLayout>
  );
}
