"use client";
import { useState, useEffect } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { ShieldCheck, KeyRound, CheckCircle2, Eye, EyeOff } from "lucide-react";
export function PaystackSettingsForm({
  organizationId,
  existingSettings,
}: {
  organizationId: string;
  existingSettings?: {
    managed_by_platform?: boolean;
    public_key: string;
    is_enabled: boolean;
    has_secret_key: boolean;
  } | null;
}) {
  const [saved, setSaved] = useState(existingSettings),
    [key, setKey] = useState(existingSettings?.public_key || ""),
    [secret, setSecret] = useState(""),
    [enabled, setEnabled] = useState(existingSettings?.is_enabled || false),
    [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/cooperative/paystack-settings", {
      signal: abort.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        setSaved(d.settings);
        setKey(d.settings?.public_key || "");
        setEnabled(!!d.settings?.is_enabled);
      })
      .catch((e) => {
        if (e.name !== "AbortError")
          setError(
            "Payment settings could not be loaded. Retry before changing keys.",
          );
      });
    return () => abort.abort();
  }, [organizationId]);
  async function save() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const r = await fetch("/api/cooperative/paystack-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          public_key: key.trim(),
          ...(secret.trim() ? { secret_key: secret.trim() } : {}),
          is_enabled: enabled,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setSaved({
        public_key: key.trim(),
        is_enabled: enabled,
        has_secret_key: !!secret.trim() || !!saved?.has_secret_key,
      });
      setSecret("");
      setSuccess(
        "Settings saved. Your secret key is stored securely; the input stays blank by design.",
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to save payment settings",
      );
    } finally {
      setBusy(false);
    }
  }
  if (saved?.managed_by_platform)
    return (
      <Card>
        <CardHeader>
          <CardTitle>Payment connection</CardTitle>
          <CardDescription>Managed by CoovantaOS</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm">
            Payments are {saved.is_enabled ? "enabled" : "disabled"}. Contact
            support for configuration changes.
          </p>
        </CardContent>
      </Card>
    );
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <KeyRound className="h-5 w-5 text-teal-600" />
          Paystack
        </CardTitle>
        <CardDescription>
          Paystack handles checkout, bank payouts and eligible receiving
          accounts. Test keys switch the wallet to simulated balances. Once a live receiving account is linked, contact support before changing the keys or payment mode.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50 p-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium">
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              Secret key:{" "}
              {saved?.has_secret_key ? "Stored securely" : "Not configured"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {saved?.public_key?.startsWith("pk_live_") ? "Live" : "Test"} mode
              · Payments {saved?.is_enabled ? "enabled" : "disabled"}
            </p>
          </div>
          {saved?.has_secret_key && (
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="gateway-public">Public key</Label>
          <Input
            id="gateway-public"
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="pk_test_…"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="gateway-secret">
            {saved?.has_secret_key
              ? "Replace secret key (optional)"
              : "Secret key"}
          </Label>
          <div className="relative">
            <Input
              id="gateway-secret"
              autoComplete="new-password"
              type={show ? "text" : "password"}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder={
                saved?.has_secret_key
                  ? "Leave blank to keep the stored key"
                  : "sk_test_…"
              }
              className="pr-12"
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={show ? "Hide new secret key" : "Show new secret key"}
              className="absolute right-1 top-0"
              onClick={() => setShow(!show)}
            >
              {show ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
          </div>
          <p className="text-xs leading-5 text-slate-500">
            Stored secrets are never sent back to your browser. Public and
            secret keys must belong to the same test/live mode.
          </p>
        </div>
        <label className="flex items-start gap-3 rounded-xl border p-4">
          <input
            type="checkbox"
            className="mt-1 accent-teal-600"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span className="text-sm">
            Enable online payments
            <span className="mt-1 block text-xs leading-5 text-slate-500">
              A stored secret key and a matching public key are required.
            </span>
          </span>
        </label>
        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        {success && (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"
          >
            {success}
          </p>
        )}
        <Button type="button" disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save payment configuration"}
        </Button>
      </CardContent>
    </Card>
  );
}
