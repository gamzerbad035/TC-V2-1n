"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
export function CooperativePaymentEditor({
  id,
  settings,
  setup,
  account,
}: {
  id: string;
  settings: {
    public_key: string;
    is_enabled: boolean;
    managed_by_platform: boolean;
  } | null;
  setup: string;
  account: {
    account_number: string;
    account_name: string;
    bank_name: string;
    mode: string;
  } | null;
}) {
  const [publicKey, setPublic] = useState(settings?.public_key || ""),
    [secret, setSecret] = useState(""),
    [enabled, setEnabled] = useState(settings?.is_enabled ?? false),
    [reason, setReason] = useState(""),
    [authorized, setAuthorized] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [status, setStatus] = useState(setup),
    [currentAccount, setAccount] = useState(account),
    [failed, setFailed] = useState(false);
  async function save(action: string) {
    if(busy) return;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const r = await fetch(`/api/super_admin/organizations/${id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          public_key: publicKey.trim(),
          ...(secret.trim() ? { secret_key: secret.trim() } : {}),
          is_enabled: enabled,
          reason,
          authorized,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setPublic("");setSecret("");
      if (d.setup.status !== "unchanged") setStatus(d.setup.status);
      else { setAccount(null); setStatus("refresh_to_check"); }
      setAuthorized(false);
      setFailed(d.setup.status === "needs_review");
      if (d.setup.account) setAccount(d.setup.account);
      setMessage(
        d.setup.message ||
          (action === "retry"
            ? "Account setup checked."
            : "Payment configuration saved."),
      );
    } catch (e) {
      setFailed(true);
      setMessage(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-xl border bg-card p-6 space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Payment configuration</h2>
        <p className="text-sm text-muted-foreground">
          Manage this cooperative’s dedicated Paystack connection. Secret keys stay on the server.
        </p>
      </div>
      <div className="rounded-lg bg-muted p-4 text-sm">
        <p>
          Receiving account: <strong>{status.replaceAll("_", " ")}</strong>
        </p>
        {currentAccount && (
          <p className="mt-2">
            {currentAccount.bank_name} · {currentAccount.account_number}
            <br />
            {currentAccount.account_name} · {currentAccount.mode} mode
          </p>
        )}
      </div>
      <details className="rounded-xl border bg-white p-4" onToggle={e=>{if(!e.currentTarget.open){setSecret("");setAuthorized(false);setReason("")}}}>
        <summary className="cursor-pointer font-medium">Manage Paystack connection</summary>
        <p className="my-3 text-sm text-slate-600">Use one dedicated merchant per cooperative. Enter a matching key pair. Saved keys are never displayed. Reconcile all outstanding payments before changing a connection.</p>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
      <div className="space-y-2">
        <Label htmlFor="managed-public">Paystack public key</Label>
        <Input
          id="managed-public"
          value={publicKey}
          onChange={(e) => setPublic(e.target.value)}
          autoComplete="off"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="managed-secret">Paystack secret key</Label>
        <Input
          id="managed-secret"
          type="password"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          autoComplete="new-password"
          placeholder="Enter the matching secret"
        />
      </div>
      <label className="flex gap-2 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        Enable payments
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={authorized}
          onChange={(e) => setAuthorized(e.target.checked)}
        />
        The cooperative has authorized receiving-account setup using its
        registered contact details.
      </label>
      <div className="space-y-2">
        <Label htmlFor="payment-reason">Support request / reason</Label>
        <Textarea
          id="payment-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={1000}
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          disabled={busy || reason.trim().length < 10}
          onClick={() => save("configure")}
        >
          {busy ? "Saving…" : "Save managed configuration"}
        </Button>
        <Button
          variant="outline"
          disabled={busy || reason.trim().length < 10}
          onClick={() => save("retry")}
        >
          Retry account setup
        </Button>
      </div>
        </fieldset>
      </details>
      {message && (
        <p role={failed ? "alert" : "status"} className="text-sm">
          {message}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Use credentials for this cooperative’s merchant integration. Existing
        receiving accounts prevent switching merchants without reconciliation.
        Paystack may require merchant or customer verification before issuing a
        live account.
      </p>
    </section>
  );
}
