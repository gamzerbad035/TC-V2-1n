"use client";
import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "@/components/shared/navigation-link";

import { Badge } from "@/components/ui/badge";
import { Building2, Copy } from "lucide-react";
type Account = {
  account_number: string;
  account_name: string;
  bank_name: string;
  mode: string;
};
export function CooperativeReceivingAccount({
  organizationId,
  compact = false,
}: {
  compact?: boolean;
  organizationId: string;
}) {
  const [account, setAccount] = useState<Account | null>(null),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [profile, setProfile] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    consent: false,
  });
  const [mode, setMode] = useState("");
  const [revision, reload] = useState(0);
  const [setup, setSetup] = useState("");
  const [webhook, setWebhook] = useState("");
  useEffect(() => {
    if (!compact)
      setWebhook(
        `${window.location.origin}/api/webhooks/paystack/cooperative/${organizationId}`,
      );
    setLoaded(false);
    setMessage("");
    let live = true;
    fetch("/api/cooperative/wallet/receiving-account", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        if (live) {
          setAccount(d.account);
          setMode(d.mode || "");
          setSetup(d.setup || "");
          setLoaded(true);
        }
      })
      .catch(() => {
        if (live)
          setMessage(
            "Receiving account could not be loaded. Refresh to try again.",
          );
      });
    return () => {
      live = false;
    };
  }, [organizationId, compact, revision]);
  async function generate() {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/cooperative/wallet/receiving-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          useRegisteredDetails: true,
          consent: profile.consent,
          mode,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error([d.error, d.help].filter(Boolean).join(" "));
      setAccount(d.account || null);
      setSetup(d.status || "");
      if (!d.account)
        setMessage(
          d.message ||
            (d.status === "waiting_gateway"
              ? "Payment connection is not configured yet. Contact CoovantaOS support."
              : d.status === "profile_required"
                ? "The registered contact details need a correction. Contact support."
                : "Account setup is awaiting review. Please contact support."),
        );
      setProfile({
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        consent: false,
      });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Account generation failed");
    } finally {
      setBusy(false);
    }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copied to clipboard.");
    } catch {
      setMessage("Copy the details displayed below.");
    }
  }
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            One account for the cooperative
          </CardTitle>
          {account && (
            <Badge variant={account.mode === "live" ? "default" : "secondary"}>
              {account.mode === "live"
                ? "Live account"
                : "Test account — no real money"}
            </Badge>
          )}
        </div>
        <CardDescription>
          {compact
            ? "Match the member’s payment reference to a verified receipt below. Only the amount after fees is credited."
            : "Optional. Everyone transfers to the same bank number. Your finance team must match each verified receipt to a member or to operating funds. Skip this if you use personal numbers or checkout."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!loaded ? (
          <p className="text-sm text-slate-500">
            {!message && "Checking account…"}
          </p>
        ) : account ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">
              {account.bank_name}
            </p>
            <div className="mt-2 flex items-center gap-3">
              <p className="font-mono text-xl sm:text-3xl font-semibold tracking-wide">
                {account.account_number}
              </p>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Copy account number"
                onClick={() => copy(account.account_number)}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <p className="mt-2 text-sm font-medium">{account.account_name}</p>
          </div>
        ) : compact ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 text-sm">
            <span>
              {setup === "needs_review"
                ? "Shared bank transfers are unavailable. Other checkout options are separate."
                : setup === "pending"
                  ? "Account setup is in progress."
                  : "Shared transfers are off. Members can use any enabled checkout."}
            </span>
            <Link
              className="font-semibold text-blue-700"
              href="/auth/cooperative/settings?tab=payment"
            >
              Manage in Settings →
            </Link>
          </div>
        ) : setup === "waiting_gateway" ? (
          <p className="text-sm">Enable Paystack first if you need a shared account.</p>
        ) : setup === "merchant_review" || setup === "pending" ? (
          <p className="text-sm">{setup === "pending" ? "Setup is in progress. Check again in three minutes." : "Account support needs to confirm ownership before shared transfers can resume."}</p>
        ) : (
          <details className="rounded-xl border p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              {mode === "test" ? "Test a shared account · Simulation only" : setup === "needs_review" ? "Review shared bank setup" : "Request a shared bank number"}
            </summary>
            <div className="mt-4 space-y-4">
            <p className="text-sm text-slate-600">
              {mode === "test" ? "Test only. Never transfer real funds." : "Live setup requires Paystack approval and may require identity checks."}
              {" "}Connect the webhook below before accepting bank transfers.
            </p>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={profile.consent}
                onChange={(e) =>
                  setProfile({ ...profile, consent: e.target.checked })
                }
              />
              <span>
                I authorize using the cooperative’s registered contact details
                with Paystack and consent to generating this cooperative’s
                receiving account.
              </span>
            </label>
            <Button
              type="button"
              onClick={generate}
              disabled={!loaded || busy || !profile.consent}
            >
              {busy ? "Checking…" : setup === "needs_review" ? "Retry " + mode + " setup" : "Request " + mode + " account"}
            </Button>
            </div>
          </details>
        )}
        {(!loaded && message || setup === "pending" || setup === "merchant_review") && (
          <Button type="button" variant="outline" onClick={() => reload(n => n + 1)}>Refresh status</Button>
        )}
        {!compact && (
          <>
            <details className="space-y-2 text-sm">
              <summary className="cursor-pointer font-medium">How to assign a shared transfer</summary>
              <p className="leading-6 text-slate-600">
                Members transfer to this account, then share their payment
                reference with your finance administrator. Verified
                shared-account receipts wait in Bank transfer receipts until
                assigned to a member wallet or cooperative operating funds. A
                bank narration or screenshot alone never credits a wallet. The
                credited amount is the transfer amount less Paystack’s reported
                processing fee.
              </p>
            </details>
            <details className="rounded-lg border p-3 text-sm">
              <summary className="cursor-pointer font-medium">
                Paystack webhook for all deposits
              </summary>
              <p className="mt-3 text-slate-600">
                Set this as the webhook URL in this cooperative’s Paystack
                dashboard for verified payment notifications. Use your deployed HTTPS address. Localhost cannot
                receive provider notifications. Keep test and live configuration
                separate.
              </p>
              <code className="my-3 block break-all rounded bg-slate-50 p-3 text-xs">
                {webhook}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copy(webhook)}
              >
                Copy webhook URL
              </Button>
            </details>
          </>
        )}
        {message && (
          <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm leading-6">
            {message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
