"use client";
import { useState } from "react";
import { useTurnstile } from "@/components/auth/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export function BusinessEmail({ signup = false }: { signup?: boolean }) {
  const captcha = useTurnstile(signup ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(code?: string) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/business/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, token: captcha.token }),
      });
      const data = await response.json();
      if (!response.ok) setMessage(data.error || "Please try again.");
      else if (data.verified) window.location.reload();
      else {
        setSent(true);
        setMessage("Check your inbox and spam folder for the latest code.");
      }
    } catch {
      setMessage("The request was interrupted. Please try again.");
    } finally {
      setBusy(false);
      captcha.reset();
    }
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(
          sent
            ? String(new FormData(event.currentTarget).get("code")).trim()
            : undefined,
        );
      }}
    >
      {sent ? (
        <>
          <p className="break-words text-sm text-muted-foreground">
            Enter the code sent to <strong>{email}</strong>.
          </p>
          <label className="grid gap-2 text-sm font-medium">
            Verification code
            <Input
              key="code"
              autoFocus
              required
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6,10}"
              maxLength={10}
              className="h-12 tracking-widest"
            />
          </label>
        </>
      ) : (
        <label className="grid gap-2 text-sm font-medium">
          Email address
          <Input
            key="email"
            type="email"
            autoComplete="email"
            placeholder="you@yourbusiness.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12"
          />
        </label>
      )}
      {captcha.field}
      <Button className="h-12" disabled={busy || !captcha.ready}>
        {busy
          ? "Please wait…"
          : sent
            ? "Verify and continue"
            : "Send verification code"}
      </Button>
      {sent && (
        <div className="flex justify-between text-sm">
          <button
            type="button"
            className="underline"
            disabled={busy}
            onClick={() => {
              setSent(false);
              setMessage("");
            }}
          >
            Change email
          </button>
          <button
            type="button"
            className="underline"
            disabled={busy || !captcha.ready}
            onClick={() => void submit()}
          >
            Resend code
          </button>
        </div>
      )}
      {message && (
        <p className="text-sm" role="status">
          {message}
        </p>
      )}
    </form>
  );
}

export function BusinessSignOut() {
  const [message, setMessage] = useState("");
  return (
    <>
      <button
        className="text-sm underline"
        onClick={async () => {
          try {
            const response = await fetch("/api/auth/sign-out", {
              method: "POST",
            });
            if (!response.ok) throw Error();
            location.reload();
          } catch {
            setMessage("Unable to sign out. Try again.");
          }
        }}
      >
        Sign out
      </button>
      <span role="status">{message}</span>
    </>
  );
}
