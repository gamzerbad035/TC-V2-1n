"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export function ResendMemberVerification({
  admin = false,
}: {
  admin?: boolean;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <details className="mt-6 rounded-xl border border-white/10 p-4 text-sm text-gray-300">
      <summary className="cursor-pointer">
        Need a new verification email?
      </summary>
      <form
        className="mt-4 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          if (busy) return;
          setMessage("");
          setBusy(true);
          try {
            const response = await fetch(
              admin
                ? "/api/auth/resend-verification"
                : "/api/member/auth/resend-verification",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  email: form.get("email"),
                  memberId: form.get("memberId"),
                }),
              },
            );
            setMessage(
              response.ok
                ? "If your details match an unverified account, check your inbox and spam folder for a verification link."
                : response.status === 429
                  ? "Please wait before requesting another verification email."
                  : "Email verification is temporarily unavailable. Please try again later.",
            );
          } catch {
            setMessage("Unable to send. Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Label htmlFor="verify-email">Email</Label>
        <Input
          className="text-foreground"
          id="verify-email"
          name="email"
          type="email"
          required
        />
        {!admin && (
          <>
            <Label htmlFor="verify-member">Member ID</Label>
            <Input
              className="text-foreground"
              id="verify-member"
              name="memberId"
              required
            />
          </>
        )}
        <Button disabled={busy} type="submit">
          {busy ? "Sending…" : "Send verification link"}
        </Button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
