"use client";
import { useRouter } from "next/navigation";
import { validCooperativeSubdomain } from "@/lib/cooperative-domain-policy";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export function CooperativePortalEditor({
  id,
  subdomain,
  status,
}: {
  id: string;
  subdomain: string;
  status: string;
}) {
  const router = useRouter();
  const [savedAddress, setSavedAddress] = useState(subdomain);
  const [value, setValue] = useState(subdomain),
    [reason, setReason] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!validCooperativeSubdomain(value)) {
      setMessage("Enter a valid cooperative subdomain.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch(`/api/super_admin/organizations/${id}/portal`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subdomain: value, reason }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setSavedAddress(value);
      router.refresh();
      setReason("");
      setMessage(
        "Cooperative address updated. Share the new address with its administrator.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-xl border bg-card p-6">
      <h2 className="text-lg font-semibold">Cooperative portal</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {["active", "approved"].includes(status)
          ? "Active"
          : status === "pending" ? "Reserved until approval" : "Portal inactive"}
        . Address changes take effect immediately and are recorded in the portal
        history.
      </p>
      <p className="mt-3 break-all font-mono text-sm">
        {savedAddress}.coovantaos.com.ng
      </p>
      <form onSubmit={save} className="mt-4 space-y-3">
        <Label htmlFor="portal-address">Subdomain</Label>
        <div className="flex min-w-0 items-center gap-2">
          <Input
            id="portal-address"
            value={value}
            onChange={(e) => setValue(e.target.value.toLowerCase())}
            required
            minLength={3}
            maxLength={40}
          />
          <span className="text-xs text-muted-foreground">
            .coovantaos.com.ng
          </span>
        </div>
        <p className="break-all text-sm text-muted-foreground">
          Proposed address: {value}.coovantaos.com.ng
        </p>
        <Label htmlFor="portal-change-reason">Correction reason</Label>
        <Input
          id="portal-change-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          minLength={10}
          maxLength={1000}
        />
        <Button disabled={busy}>
          {busy ? "Saving…" : "Save cooperative address"}
        </Button>
        {message ? (
          <p role="status" className="text-sm">
            {message}
          </p>
        ) : null}
      </form>
    </section>
  );
}
