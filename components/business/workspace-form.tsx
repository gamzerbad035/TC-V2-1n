"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { validCooperativeSubdomain } from "@/lib/cooperative-domain-policy";

export function WorkspaceForm({
  action,
  domain,
  ownerId,
  paidOrder,
}: {
  action: (state: string, data: FormData) => Promise<string>;
  domain: string;
  ownerId: string;
  paidOrder?: { name: string; plan: string; annual: boolean } | null;
}) {
  const [name, setName] = useState(paidOrder?.name ?? "");
  const [slug, setSlug] = useState("");
  const [step, setStep] = useState(paidOrder ? 3 : 1);
  const [plan, setPlan] = useState(paidOrder?.plan || "starter");
  const [period, setPeriod] = useState(
    paidOrder?.annual ? "annual" : "monthly",
  );
  const draftKey = "pos-signup-" + ownerId;
  useEffect(() => {
    if (paidOrder) return;
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || "null");
      if (d) {
        setName(d.name);
        setSlug(d.slug);
        setPlan(d.plan);
        setPeriod(d.period);
        setStep(d.step);
      }
    } catch {}
  }, [draftKey, paidOrder]);
  function advance(next: number) {
    const suggestion =
      slug ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40);
    setSlug(suggestion);
    setStep(next);
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({ name, slug: suggestion, period, plan, step: next }),
      );
    } catch {}
  }
  const amount =
    (plan === "starter" ? 5000 : 12000) * (period === "annual" ? 10 : 1);
  const [check, setCheck] = useState<{
    slug: string;
    status: "available" | "taken" | "error";
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, submit, pending] = useActionState(action, "");
  const valid = validCooperativeSubdomain(slug);
  useEffect(() => {
    if (step !== 3 || !valid) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(
          "/api/cooperative/subdomain?name=" + encodeURIComponent(slug),
          { signal: controller.signal, cache: "no-store" },
        );
        const result = await response.json();
        if (!response.ok || result.name !== slug) throw new Error();
        if (!controller.signal.aborted)
          setCheck({ slug, status: result.available ? "available" : "taken" });
      } catch {
        if (!controller.signal.aborted) setCheck({ slug, status: "error" });
      }
    }, 450);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [slug, valid, step, attempt]);
  const status = check?.slug === slug ? check.status : null;
  const hint = !slug
    ? "Choose the address your team will use to sign in."
    : !valid
      ? "Choose an unreserved name of 3–40 lowercase letters, numbers or hyphens. Start with a letter and end with a letter or number."
      : status === "available"
        ? slug + "." + domain + " is available."
        : status === "taken"
          ? "This address is already in use. Try another name."
          : status === "error"
            ? "We couldn’t check this address."
            : "Checking address availability…";
  return (
    <form
      onSubmit={(e) => {
        if (step < 3) {
          e.preventDefault();
          advance(step + 1);
        }
      }}
      action={submit}
      className="grid gap-5"
    >
      {step === 1 ? (
        <>
          <label className="grid gap-2 text-sm font-medium">
            Business name
            <Input
              className="h-12"
              required
              name="name"
              maxLength={160}
              placeholder="Kadu Mart"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="organization"
            />
          </label>
          <Button disabled={!name.trim()}>Choose a plan</Button>
        </>
      ) : step === 2 ? (
        <>
          <h3 className="font-semibold">Choose your plan</h3>
          <label>
            Billing period
            <select
              className="block w-full rounded border p-2"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Annual · two months free</option>
            </select>
          </label>
          {["starter", "growth"].map((tier) => (
            <label key={tier} className="rounded-xl border p-4">
              <input
                type="radio"
                checked={plan === tier}
                onChange={() => setPlan(tier)}
              />{" "}
              <strong className="capitalize">{tier}</strong> · ₦
              {(
                (tier === "starter" ? 5000 : 12000) *
                (period === "annual" ? 10 : 1)
              ).toLocaleString("en-NG")}{" "}
              / {period === "annual" ? "year" : "month"}
              <span className="mt-1 block text-sm">
                {tier === "starter"
                  ? "1 branch · 2 cashiers · 500 products"
                  : "3 branches · 10 cashiers · 3,000 products"}
              </span>
            </label>
          ))}
          <Button>Review workspace address</Button>
          <button type="button" onClick={() => advance(1)}>
            Back
          </button>
        </>
      ) : (
        <>
          <input type="hidden" name="name" value={name} />
          <input type="hidden" name="plan" value={plan} />
          <input type="hidden" name="period" value={period} />
          <p>
            <strong>{name}</strong> · {plan} · {period}
          </p>
          <div>
            <label htmlFor="pos-address" className="text-sm font-medium">
              Workspace address
            </label>
            <div className="mt-2 flex items-center rounded-md border border-input bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
              <input
                id="pos-address"
                className="h-12 min-w-0 flex-1 bg-transparent outline-none"
                name="slug"
                value={slug}
                onChange={(e) => {
                  setCheck(null);
                  setSlug(e.target.value.toLowerCase());
                }}
                required
                maxLength={40}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="kadumart"
                aria-describedby="pos-address-status"
              />
              <span className="text-sm text-muted-foreground">.{domain}</span>
            </div>
            <p
              id="pos-address-status"
              role="status"
              className="mt-2 break-words text-sm text-muted-foreground"
            >
              {hint}
            </p>
            {status === "error" && (
              <button
                type="button"
                className="mt-2 text-sm underline"
                onClick={() => {
                  setCheck(null);
                  setAttempt((a) => a + 1);
                }}
              >
                Check again
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            className="h-12"
            disabled={
              pending || !name.trim() || !valid || status !== "available"
            }
          >
            {pending
              ? "Please wait…"
              : paidOrder
                ? "Activate paid workspace"
                : "Proceed to payment · ₦" + amount.toLocaleString("en-NG")}
          </Button>
          {!paidOrder && (
            <button type="button" onClick={() => advance(2)}>
              Change plan
            </button>
          )}
        </>
      )}
    </form>
  );
}
