"use client";
import { useState, type FormEvent } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
export default function FindCooperative() {
  const [id, setId] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [portal, setPortal] = useState<{ name: string; url: string } | null>(null);
  async function find(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setPortal(null);
    try {
      const r = await fetch(
        "/api/cooperative/portal-lookup?id=" + encodeURIComponent(id),
      );
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setPortal(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title="Find your cooperative"
      description="Enter your Cooperative ID to open your organisation’s portal."
    >
      <form onSubmit={find} className="space-y-4">
        <Label htmlFor="cooperative-id">Cooperative ID</Label>
        <Input
          id="cooperative-id"
          required
          value={id}
          onChange={(e) => setId(e.target.value.toUpperCase())}
          placeholder="COOP12345678"
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button disabled={busy} className="w-full">
          {busy ? "Finding your portal…" : "Find cooperative"}
        </Button>
      </form>
      {portal ? (
        <section className="mt-6 space-y-3 rounded-xl border p-4">
          <h2 className="font-semibold">{portal.name}</h2>
          <p className="break-all text-sm text-muted-foreground">
            {portal.url}
          </p>
          <div className="grid gap-2">
            <Button asChild>
              <a href={portal.url + "/member"}>Member portal</a>
            </Button>
            <Button asChild variant="outline">
              <a href={portal.url + "/staff"}>Staff portal</a>
            </Button>
            <Button asChild variant="outline">
              <a href={portal.url}>Cooperative administrator</a>
            </Button>
          </div>
        </section>
      ) : null}
    </AuthShell>
  );
}
