"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function StaffSetup() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const accept = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams(window.location.search);
      const response = await fetch("/api/staff/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token_hash: params.get("token_hash"),
          type: params.get("type"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      window.location.replace("/auth/reset-password?portal=staff");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Setup unavailable.");
      setBusy(false);
    }
  };
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f7f3] p-6">
      <section className="w-full max-w-md rounded-3xl border bg-white p-8">
        <p className="text-xs uppercase tracking-widest text-teal-700">
          CoovantaOS staff access
        </p>
        <h1 className="mt-4 text-2xl font-semibold">Set up your account</h1>
        <p className="mt-4 text-sm leading-6 text-slate-500">
          Continue to verify this invitation and choose your own password. This
          link is personal and can be used only once. If you already use this
          email for CoovantaOS, the new password applies to that login.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
        <Button disabled={busy} onClick={accept} className="mt-6 w-full">
          {busy ? "Verifying…" : "Continue securely"}
        </Button>
        <Link
          href="/staff/login"
          className="mt-5 block text-center text-sm text-teal-800 underline"
        >
          Return to staff sign-in
        </Link>
      </section>
    </main>
  );
}
