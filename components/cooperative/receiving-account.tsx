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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
}: {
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
  const [webhook, setWebhook] = useState("");
  useEffect(() => {
    setWebhook(
      `${window.location.origin}/api/webhooks/paystack/cooperative/${organizationId}`,
    );
    let live = true;
    fetch("/api/cooperative/wallet/receiving-account")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        if (live) {
          setAccount(d.account);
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
  }, [organizationId]);
  async function generate() {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/cooperative/wallet/receiving-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const d = await r.json();
      if (!r.ok) throw Error([d.error, d.help].filter(Boolean).join(" "));
      setAccount(d.account);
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
            Cooperative receiving account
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
          A Paystack dedicated account for incoming NGN bank transfers. Existing
          cooperatives can generate their account here.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {account ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">
              {account.bank_name}
            </p>
            <div className="mt-2 flex items-center gap-3">
              <p className="font-mono text-3xl font-semibold tracking-wider">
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
        ) : (
          <div className="space-y-4 rounded-xl border p-4">
            <p className="text-sm text-slate-600">
              Save and enable your cooperative’s Paystack keys first. Enter the
              authorized account contact’s real details. Paystack controls
              approval and the final account name; financial services may need
              additional identity verification.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["first_name", "Contact first name"],
                  ["last_name", "Contact last name"],
                  ["email", "Dedicated cooperative email"],
                  ["phone", "Contact phone"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-2">
                  <Label htmlFor={`receiving-${key}`}>{label}</Label>
                  <Input
                    id={`receiving-${key}`}
                    type={
                      key === "email"
                        ? "email"
                        : key === "phone"
                          ? "tel"
                          : "text"
                    }
                    value={profile[key]}
                    onChange={(e) =>
                      setProfile({ ...profile, [key]: e.target.value })
                    }
                    maxLength={key === "email" ? 254 : 80}
                  />
                </div>
              ))}
            </div>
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
                I am authorized to provide these contact details to Paystack and
                consent to generating this cooperative’s receiving account.
              </span>
            </label>
            <Button
              type="button"
              onClick={generate}
              disabled={!loaded || busy || !profile.consent}
            >
              {busy ? "Generating account…" : "Generate receiving account"}
            </Button>
          </div>
        )}
        <div className="space-y-2 text-sm">
          <p className="font-medium">Incoming payments stay traceable</p>
          <p className="leading-6 text-slate-600">
            Members transfer to this account, then share their payment reference
            with your finance administrator. Verified shared-account receipts
            wait in Bank transfer receipts until assigned to a member wallet or
            cooperative operating funds. A bank narration or screenshot alone
            never credits a wallet. The credited amount is the transfer amount
            less Paystack’s reported processing fee.
          </p>
        </div>
        <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            Connect Paystack bank-transfer notifications
          </summary>
          <p className="mt-3 text-slate-600">
            Set this as the webhook URL in this cooperative’s Paystack
            dashboard. Use your deployed HTTPS address; localhost cannot receive
            provider notifications. Keep test and live configuration separate.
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
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
