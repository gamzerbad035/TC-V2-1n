"use client";
import { useState } from "react";
import { useTurnstile } from "@/components/auth/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export function BusinessEmail({ signup = false }: { signup?: boolean }) {
  const captcha = useTurnstile(signup ? "signup" : "login");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const email = new FormData(e.currentTarget).get("email");
        try {
          const r = await fetch("/api/business/session", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email, token: captcha.token }),
          });
          const data = await r.json();
          setMessage(data.error || data.message);
        } catch {
          setMessage("Email request interrupted. Please retry.");
        } finally {
          setBusy(false);
          captcha.reset();
        }
      }}
    >
      <label>
        Email address
        <Input name="email" type="email" autoComplete="email" required />
      </label>
      {captcha.field}
      <Button disabled={busy || !captcha.ready}>Email me a sign-in link</Button>
      <p role="status">{message}</p>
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
