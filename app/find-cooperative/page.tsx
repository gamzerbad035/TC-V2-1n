"use client";
import { useState, type FormEvent } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
const portals = [
  { label: "Administrator", path: "/login" },
  { label: "Member", path: "/member" },
  { label: "Staff", path: "/staff" },
];

export default function FindCooperative() {
  const [portal, setPortal] = useState(portals[0]);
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
      window.location.assign(d.url + portal.path);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title="Find your cooperative"
      description="Choose your role and enter your Cooperative ID to open the right sign-in page."
    >
      <form onSubmit={find} className="space-y-4">
        <fieldset disabled={busy}>
          <legend className="mb-2 text-sm font-medium">Sign in as</legend>
          <div className="flex flex-wrap gap-2">
            {portals.map((option) => (
              <label key={option.path} className="flex-1 cursor-pointer">
                <input
                  type="radio"
                  name="role"
                  className="peer sr-only"
                  checked={portal === option}
                  onChange={() => setPortal(option)}
                  value={option.path}
                />
                <span className="block rounded-lg border px-2 py-3 text-center text-sm font-medium peer-checked:border-blue-600 peer-checked:bg-blue-50 peer-checked:text-blue-800 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 peer-focus-visible:ring-offset-2">
                  {option.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Label htmlFor="cooperative-id">Cooperative ID</Label>
        <Input
          id="cooperative-id"
          className="h-12 font-mono"
          required
          disabled={busy}
          value={id}
          onChange={(e) => setId(e.target.value.toUpperCase())}
          placeholder="COOP12345678"
        />
        <p className="text-xs leading-5 text-muted-foreground">
          If you don’t know the ID, ask your cooperative for its sign-in link.
        </p>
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
