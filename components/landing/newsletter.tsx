"use client";
import { useState } from "react";
import { ArrowRight, MailCheck, Mail, MessagesSquare } from "lucide-react";
import { useTurnstile } from "@/components/auth/turnstile";
import { Button } from "@/components/ui/button";
export function Newsletter() {
  const [email, setEmail] = useState(""),
    [message, setMessage] = useState(""),
    [enquiry, toggle] = useState(false),
    [optIn, opt] = useState(false);
  const [busy, wait] = useState(false),
    [sent, done] = useState(false),
    [error, fail] = useState(""),
    [started, start] = useState(false);
  const bot = useTurnstile("newsletter");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !bot.ready) return;
    wait(true);
    fail("");
    try {
      const r = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          message: enquiry ? message : "",
          subscribe: !enquiry || optIn,
          turnstileToken: bot.token,
        }),
      });
      if (!r.ok) {
        fail((await r.json()).error);
        return;
      }
      done(true);
      setEmail("");
      setMessage("");
      opt(false);
      start(false);
    } catch {
      fail("Unable to send your request. Check your connection and try again.");
    } finally {
      wait(false);
      bot.reset();
    }
  }
  return (
    <section
      aria-labelledby="newsletter-title"
      id="newsletter"
      className="scroll-mt-24 border-t border-blue-100 bg-[#eff5ff] px-5 py-14 sm:px-8 lg:py-20"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-7 lg:grid-cols-[.92fr_1.08fr] lg:gap-16">
        <div>
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary">
            {enquiry ? <MessagesSquare size={19} /> : <Mail size={19} />}
            {enquiry ? "Contact our team" : "CoovantaOS newsletter"}
          </div>
          <h2
            id="newsletter-title"
            className="text-balance text-3xl font-semibold tracking-tight text-[#062363] sm:text-4xl"
          >
            {enquiry ? "How can we help?" : "News for your cooperative"}
          </h2>
          <p className="mt-3 max-w-md leading-7 text-slate-600">
            {enquiry
              ? "Ask about pricing, onboarding or a feature your cooperative needs. Our team will reply by email."
              : "Get product updates, practical guides and tips for managing savings, loans and member accounts."}
          </p>
          {!sent && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                toggle(!enquiry);
                fail("");
                opt(false);
              }}
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
            >
              {enquiry ? "Back to newsletter" : "Send an enquiry"}
              <ArrowRight size={16} />
            </button>
          )}
        </div>
        <div className="min-w-0 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-7">
          {sent ? (
            <div role="status">
              <MailCheck className="mb-3 text-primary" />
              <h3 className="text-lg font-semibold">Check your inbox</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Confirm your request using the link we sent you. It expires in
                24 hours.
              </p>
              <button
                type="button"
                className="mt-4 text-sm font-semibold text-primary"
                onClick={() => done(false)}
              >
                Use another email
              </button>
            </div>
          ) : (
            <form
              onSubmit={submit}
              className="space-y-4"
              onFocus={() => start(true)}
            >
              <label className="grid gap-2 text-sm font-semibold">
                Email address
                <input
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    start(true);
                  }}
                  placeholder="you@example.com"
                  className="h-12 min-w-0 rounded-lg border bg-white px-3 text-base font-normal outline-primary"
                />
              </label>
              {enquiry && (
                <>
                  <label className="grid gap-2 text-sm font-semibold">
                    Your enquiry
                    <textarea
                      className="min-w-0 rounded-lg border p-3 text-base font-normal outline-primary"
                      required
                      maxLength={1500}
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can we help your cooperative?"
                    />
                  </label>
                  <label className="flex items-start gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 shrink-0 accent-blue-700"
                      checked={optIn}
                      onChange={(e) => opt(e.target.checked)}
                    />
                    Also send me newsletters and product updates.
                  </label>
                </>
              )}
              {started && bot.field}
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                disabled={busy || (started && !bot.ready)}
                className="h-12 w-full text-base"
              >
                {busy ? "Sending…" : enquiry ? "Send enquiry" : "Subscribe"}
                <ArrowRight className="size-4" />
              </Button>
              <p className="text-xs leading-5 text-slate-500">
                {enquiry
                  ? "Please leave out account numbers, passwords and PINs."
                  : "Confirm by email. Unsubscribe at any time."}{" "}
                <a className="underline" href="/privacy">
                  Privacy policy
                </a>
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
