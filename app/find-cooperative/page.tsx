"use client";
import { useState, type FormEvent } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
export default function FindCooperative() {
  const [id, setId] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function find(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      const r = await fetch(
        "/api/cooperative/portal-lookup?id=" + encodeURIComponent(id),
      );
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      window.location.assign(d.url + "/login");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title="Administrator access"
      description="Enter your Cooperative ID to continue to your administrator sign-in page."
    >
      <form onSubmit={find} className="space-y-4">
        <Label htmlFor="cooperative-id">Cooperative ID</Label>
        <Input
          id="cooperative-id"
          className="h-12 font-mono"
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
        <Button disabled={busy} className="h-12 w-full">
          {busy ? "Finding your portal…" : "Continue to sign in"}
        </Button>
      </form>
    </AuthShell>
  );
}
