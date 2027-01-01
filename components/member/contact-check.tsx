"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useTurnstile } from "@/components/auth/turnstile";
import { CheckCircle2, Mail, Smartphone } from "lucide-react";
type Step = "start" | "email" | "sms_ready" | "sms" | "verified";
export function ContactCheck({
  email,
  phone,
  org,
  registration,
  wallet = false,
  onVerified,
}: {
  email: string;
  phone?: string;
  org?: string;
  registration?: string;
  wallet?: boolean;
  onVerified: (proof: string) => void;
}) {
  const [stage, go] = useState<Step>("start"),
    [token, hold] = useState(""),
    [code, edit] = useState(""),
    [busy, wait] = useState(false),
    [error, say] = useState(""),
    [delay, tick] = useState(0);
  const bot = useTurnstile("signup");
  useEffect(() => {
    if (delay < 1) return;
    const id = setTimeout(() => tick((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [delay]);
  const sms = stage === "sms" || stage === "sms_ready",
    entry = stage === "email" || stage === "sms",
    confirmed = stage === "verified";
  async function act(action: string) {
    if (busy) return;
    wait(true);
    say("");
    try {
      const r = await fetch("/api/member/auth/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          phone,
          org,
          registration,
          purpose: wallet ? "wallet" : "signup",
          action,
          code,
          token,
          turnstileToken: bot.token,
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        if (r.status === 410) {
          go("start");
          edit("");
          tick(0);
          bot.reset();
        }
        throw Error(d.error || "Verification unavailable.");
      }
      if (d.token) hold(d.token);
      if (d.stage === "verified") onVerified(token);
      go(d.stage);
      edit("");
      tick(["sms", "email"].includes(d.stage) ? 60 : 0);
    } catch (e) {
      say(e instanceof Error ? e.message : "Please try again.");
    } finally {
      if (action === "email") bot.reset();
      wait(false);
    }
  }
  const action =
    stage === "start"
      ? "email"
      : stage === "email"
        ? "confirmEmail"
        : stage === "sms_ready"
          ? "sms"
          : "confirmSms";
  return (
    <section className="my-5 space-y-3 rounded-2xl border bg-slate-50 p-4 text-sm text-slate-800">
      <h3 className="flex items-center gap-2 font-semibold text-blue-950">
        {confirmed ? (
          <CheckCircle2 className="text-emerald-600" size={18} />
        ) : sms ? (
          <Smartphone size={18} />
        ) : (
          <Mail size={18} />
        )}
        {confirmed
          ? wallet
            ? "Deposit email verified"
            : "Email and phone verified"
          : sms
            ? "2 of 2 · Verify your phone"
            : wallet
              ? "Verify your deposit email"
              : "1 of 2 · Verify your email"}
      </h3>
      <p aria-live="polite" className="break-words">
        {confirmed
          ? wallet
            ? "Use Generate Account Number to continue."
            : "You can now submit your application within 15 minutes."
          : entry
            ? "Enter the six-digit code sent to " +
              (sms ? phone : email) +
              ". It expires in " +
              (sms ? "5" : "10") +
              " minutes."
            : sms
              ? "Email verified. Send a code to " +
                phone +
                " to confirm your phone."
              : "Send a one-time code to " +
                email +
                ". Stay on this page to enter it."}
      </p>
      {!confirmed && (
        <>
          {entry && (
            <input
              aria-label={sms ? "SMS code" : "Email code"}
              type="text"
              autoComplete="one-time-code"
              inputMode="numeric"
              placeholder="000000"
              className="block w-full max-w-xs rounded-xl border bg-white p-3 text-center font-mono text-2xl tracking-[0.4em]"
              value={code}
              onChange={(e) =>
                edit(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (code.length === 6) void act(action);
                }
              }}
            />
          )}
          {!sms && (stage === "start" || !delay) && bot.field}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => act(action)}
              disabled={
                busy ||
                (stage === "start" && !bot.ready) ||
                (entry && code.length !== 6)
              }
            >
              {busy
                ? "Please wait…"
                : entry
                  ? "Verify code"
                  : sms
                    ? "Send SMS code"
                    : "Send email code"}
            </Button>
            {entry && (
              <Button
                type="button"
                disabled={busy || delay > 0 || (!sms && !bot.ready)}
                variant="outline"
                onClick={() => act(sms ? "sms" : "email")}
              >
                {delay ? "Resend in " + delay + "s" : "Resend code"}
              </Button>
            )}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
