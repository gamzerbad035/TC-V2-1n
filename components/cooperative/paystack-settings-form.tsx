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
  onSaved,
}: {
  organizationId: string;
  onSaved?: () => void;
  existingSettings?: {
    revision?: string | null;
    live_link?: string | null;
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
  const [ready, setReady] = useState(false);
  const [retry, reload] = useState(0);
  const [confirmed, confirm] = useState(false);
  const savedMode = saved?.public_key?.split("_")[1];
  const proposed = /^pk_(test|live)_[a-zA-Z0-9]+$/.exec(key.trim())?.[1];
  const switching = !!(savedMode && proposed && proposed !== savedMode);
  const locked = !!saved?.live_link;
  const changed = key.trim() !== (saved?.public_key || "") || !!secret.trim() || enabled !== !!saved?.is_enabled;
  const warning = !key.trim() || !proposed ? "Enter a valid Paystack public key."
    : secret.trim() && !new RegExp("^sk_" + proposed + "_[a-zA-Z0-9]+$").test(secret.trim())
      ? "Use public and secret keys from the same Paystack mode."
    : !secret.trim() && (!saved?.has_secret_key || key.trim() !== saved?.public_key)
      ? "Enter the matching secret whenever you change the public key." : "";
  useEffect(() => {
    setReady(false);
    setError("");
    setSuccess("");
    setSecret("");
    confirm(false);
    const abort = new AbortController();
    fetch("/api/cooperative/paystack-settings", {
      signal: abort.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        if (abort.signal.aborted) return;
        setSaved(d.settings);
        setReady(true);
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
  }, [organizationId, retry]);
  async function save() {
    if (busy || !ready || warning || !changed || (switching && !confirmed)) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const r = await fetch("/api/cooperative/paystack-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          public_key: key.trim(),
          revision: saved?.revision ?? null,
          confirm_mode: switching && confirmed ? proposed : undefined,
          ...(secret.trim() ? { secret_key: secret.trim() } : {}),
          is_enabled: enabled,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      confirm(false);
      setShow(false);
      setKey(key.trim());
      setSaved({
        revision: d.revision,
        live_link: saved?.live_link,
        public_key: key.trim(),
        is_enabled: enabled,
        has_secret_key: !!secret.trim() || !!saved?.has_secret_key,
      });
      setSecret("");
      onSaved?.();
      setSuccess(enabled
        ? proposed === "live" ? "Live checkout enabled. Members can choose Paystack under Fund Wallet." : "Test checkout enabled. Use simulated funds only."
        : "Saved. New Paystack checkouts are off.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to save payment settings",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!ready) return (
    <div className="rounded-xl border bg-white p-5 text-sm" role="status">
      {error || "Checking saved Paystack settings…"}
      {error && <Button type="button" variant="outline" className="ml-3" onClick={() => reload(n => n + 1)}>Retry</Button>}
    </div>
  );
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
          Use keys from one Paystack merchant. Saving connects checkout and leaves shared bank account setup separate.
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
              {savedMode ? "Saved mode · " + (savedMode === "live" ? "Live" : "Test") : "No keys saved"}
              · Payments {saved?.is_enabled ? "enabled" : "disabled"}
            </p>
          </div>
          {saved?.has_secret_key && (
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          )}
        </div>
        {locked && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          A live bank setup is linked. Contact Account support before changing merchants or keys.
          You can still pause checkout.
        </p>}
        <fieldset disabled={busy || locked} className="min-w-0 space-y-4" onChange={() => { setSuccess(""); setError(""); }}>
        <div className="space-y-2">
          <Label htmlFor="gateway-public">Public key</Label>
          <Input
            id="gateway-public"
            autoComplete="off"
            value={key}
            onChange={(e) => { setKey(e.target.value); confirm(false); }}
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
        </fieldset>
        {changed && warning && <p role="status" className="text-sm text-amber-900">{warning}</p>}
        {switching && <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
          <input type="checkbox" checked={confirmed} disabled={busy} className="mt-1" onChange={e => confirm(e.target.checked)} />
          {proposed === "test"
            ? "Switch all wallets to simulated balances. Live deposits through other providers will also be unavailable. Keep your live keys safe to restore access."
            : "Switch all wallets to live balances. Test funds and test bank details stay separate. Live payments can move real money."}
        </label>}
        <label className="flex items-start gap-3 rounded-xl border p-4">
          <input
            type="checkbox"
            className="mt-1 accent-teal-600"
            disabled={busy}
            checked={enabled}
            onChange={(e) => { setEnabled(e.target.checked); setSuccess(""); setError(""); }}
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
        <Button type="button" disabled={busy || !changed || !!warning || (switching && !confirmed)} onClick={save}>
          {busy ? "Saving…" : "Save Paystack settings"}
        </Button>
        {changed && <Button type="button" variant="ghost" disabled={busy} onClick={() => reload(n => n + 1)}>Discard edits</Button>}
      </CardContent>
    </Card>
  );
}
