"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
export function AccountSupport({ platform }: { platform: boolean }) {
  const [query, setQuery] = useState(""),
    [result, setResult] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [target, setTarget] = useState<{
      id: string;
      kind: string;
      name: string;
      action?: "password_reset" | "resend_account";
    } | null>(null),
    [reason, setReason] = useState("");
  const base = platform
    ? "/api/super_admin/support"
    : "/api/cooperative/support";
  async function search(q = query) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const r = await fetch(base + "?q=" + encodeURIComponent(q), {
        cache: "no-store",
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setResult(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const q = new URL(window.location.href).searchParams.get("q");
    if (q) {
      setQuery(q);
      void search(q);
    }
  }, []);
  async function reset() {
    if (!target) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: target.id,
          kind: target.kind,
          reason,
          action: target.action || "password_reset",
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setNotice(d.message);
      setTarget(null);
      setReason("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <form
        className="flex flex-wrap gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <Label htmlFor="support-query" className="sr-only">
          Search accounts and payments
        </Label>
        <Input
          id="support-query"
          className="flex-1 min-w-60"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            platform
              ? "Cooperative ID, Member ID, name, email or payment reference"
              : "Member ID, name, email or payment reference"
          }
          maxLength={150}
        />
        <Button disabled={busy || query.trim().length < 3}>
          {busy ? "Searching…" : "Search"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}
      {result && (
        <>
          <section className="space-y-3">
            <h2 className="font-semibold">Cooperatives</h2>
            {result.organizations.map((o: any) => (
              <article
                key={o.id}
                className="rounded-xl border p-4 flex flex-wrap justify-between gap-4"
              >
                <div>
                  <p className="font-medium">{o.name}</p>
                  <p className="font-mono text-sm">{o.cooperative_id}</p>
                  <p className="text-sm text-muted-foreground">
                    {o.status} · {o.subscription_status}
                  </p>
                </div>
                {platform && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" asChild>
                      <Link href={"/auth/super_admin/organizations/" + o.id}>
                        Manage cooperative
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setReason("");
                        setTarget({
                          id: o.id,
                          kind: "cooperative",
                          name: o.name,
                        });
                      }}
                    >
                      Send owner password reset
                    </Button>
                  </div>
                )}
              </article>
            ))}
            {!result.organizations.length && (
              <p className="text-sm text-muted-foreground">
                No matching cooperatives.
              </p>
            )}
          </section>
          <section className="space-y-3">
            <h2 className="font-semibold">Members</h2>
            {result.members.map((m: any) => (
              <article
                key={m.id}
                className="rounded-xl border p-4 flex flex-wrap justify-between gap-4"
              >
                <div>
                  <p className="font-medium">{m.full_name}</p>
                  <p className="font-mono text-sm">{m.member_id}</p>
                  <p className="text-sm text-muted-foreground">
                    {m.email} · {m.status} · Email{" "}
                    {m.email_verified ? "verified" : "unverified"}
                    {m.locked_until ? " · Login lock recorded" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!m.email_verified && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setReason("");
                        setTarget({
                          id: m.id,
                          kind: "member",
                          name: m.full_name,
                          action: "resend_account",
                        });
                      }}
                    >
                      Resend setup / verification email
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={() => {
                      setReason("");
                      setTarget({
                        id: m.id,
                        kind: "member",
                        name: m.full_name,
                        action: "password_reset",
                      });
                    }}
                  >
                    Send password reset
                  </Button>
                </div>
              </article>
            ))}
            {!result.members.length && (
              <p className="text-sm text-muted-foreground">
                No matching members.
              </p>
            )}
          </section>
          <section className="space-y-3">
            <h2 className="font-semibold">Payment records</h2>
            {result.payments.map((p: any, i: number) => (
              <article
                key={p.source + ":" + p.reference + ":" + i}
                className="rounded-xl border p-4"
              >
                <p className="font-medium">
                  {p.source} · {p.status}
                  {p.mode ? " · " + p.mode : ""}
                </p>
                <p className="break-all font-mono text-sm">{p.reference}</p>
                <p className="text-sm">
                  ₦
                  {Number(p.amount).toLocaleString("en-NG", {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </article>
            ))}
            {!result.payments.length && (
              <p className="text-sm text-muted-foreground">
                No matching payment records.
              </p>
            )}
          </section>
          <p className="text-xs text-muted-foreground">
            Results are limited to 20 accounts and 25 payments per source.
            Refine your search to locate a specific record.
          </p>
        </>
      )}
      <Dialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open && !busy) setTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {target?.action === "resend_account"
                ? "Resend account email"
                : "Send password-reset instructions"}
            </DialogTitle>
            <DialogDescription>
              Send a secure account email to {target?.name} at their registered
              address. No password will be changed by this action.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="reset-reason">
            Customer request / support reason
          </Label>
          <Textarea
            id="reset-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={1000}
          />
          <Button disabled={busy || reason.trim().length < 10} onClick={reset}>
            {busy ? "Sending…" : "Send email"}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
