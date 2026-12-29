"use client";
import { OfferPrice } from "@/components/marketing/offers";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
const money = (k: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(k / 100);
async function fetchBilling(url: string) {
  const r = await fetch(url, { cache: "no-store" });
  const d = await r.json();
  if (!r.ok) throw Error(d.error);
  return d;
}
export function PlanUpgradeManager({
  currentPlan,
  organizationId,
  organizationName,
}: {
  currentPlan: SubscriptionPlan;
  organizationId: string;
  organizationName: string;
}) {
  const router = useRouter(),
    { data, error, mutate } = useSWR(
      "/api/cooperative/subscription/billing?organizationId=" + organizationId,
      fetchBilling,
    );
  const [promo, setPromo] = useState("");
  const [period, setPeriod] = useState<"monthly" | "annual">(
      currentPlan.endsWith("annual") ? "annual" : "monthly",
    ),
    [quote, setQuote] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [open, setOpen] = useState(false);
  const plan =
    SUBSCRIPTION_PLANS[
      (data?.organization?.subscription_plan || currentPlan) as SubscriptionPlan
    ];
  async function verify(reference: string) {
    setBusy(true);
    setMessage("Verifying payment…");
    try {
      const r = await fetch("/api/cooperative/subscription/verify-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setMessage(d.message || "Payment verified");
      await mutate();
      router.refresh();
      if (new URL(location.href).searchParams.has("reference"))
        history.replaceState(null, "", "/auth/cooperative/subscription");
    } catch (e) {
      setMessage(
        (e instanceof Error ? e.message : "Verification unavailable") +
          ". Keep the reference and retry; do not pay again.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const reference =
      new URL(location.href).searchParams.get("reference") ||
      new URL(location.href).searchParams.get("trxref");
    if (reference?.startsWith("TCPLAN-")) verify(reference);
  }, []);
  async function select(target: string) {
    setBusy(true);
    setMessage("");
    setQuote(null);
    setOpen(true);
    try {
      const r = await fetch("/api/cooperative/change-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "quote",
          newPlan: target,
          promoCode: promo.trim(),
          organizationId,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setQuote(d.quote);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Quote unavailable");
    } finally {
      setBusy(false);
    }
  }
  async function checkout() {
    if (!quote) return;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/cooperative/change-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "checkout", invoiceId: quote.id }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      go(d.authorization_url);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Checkout unavailable");
      await mutate();
      setBusy(false);
    }
  }
  function go(raw: string) {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.hostname !== "checkout.paystack.com")
      throw Error("Unexpected checkout destination");
    window.location.assign(u.href);
  }
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>{plan?.name || "Subscription"}</CardTitle>
              <CardDescription>
                {organizationName} · Current subscription
              </CardDescription>
            </div>
            <Badge variant="secondary">
              {data?.organization?.subscription_status || "Loading status…"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-slate-600">
            Pay securely through Paystack. Your current access stays unchanged
            until payment is verified. Subscriptions are separate from
            cooperative and member wallet funds.
          </p>
          {data?.organization?.subscription_status === "pending_payment" && (
            <Alert>
              <AlertDescription>
                <p>
                  Your cooperative is registered. Activate your selected plan
                  through Paystack to open your workspace. Access starts after
                  verified payment.
                </p>
                <Button
                  type="button"
                  className="mt-3"
                  disabled={busy || !data.configured}
                  onClick={() => select(data.organization.subscription_plan)}
                >
                  Activate {plan?.name} through Paystack
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {data?.usage && (
            <p className="text-sm">
              <strong>{data.usage.total_members}</strong> members ·{" "}
              {plan?.maxMembers === null
                ? "Unlimited member capacity"
                : `${plan?.maxMembers ?? "—"} member limit`}{" "}
              · {data.usage.admin_count} administrator accounts
            </p>
          )}
          {data?.organization?.scheduled_subscription_plan && (
            <Alert>
              <AlertDescription>
                Paid downgrade to{" "}
                {
                  SUBSCRIPTION_PLANS[
                    data.organization
                      .scheduled_subscription_plan as SubscriptionPlan
                  ]?.name
                }{" "}
                starts{" "}
                {new Date(
                  data.organization.scheduled_subscription_start,
                ).toLocaleDateString("en-GB")}
                . Current features remain available until then.
              </AlertDescription>
            </Alert>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>
                {error.message}{" "}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => mutate()}
                >
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {data && !data.configured && (
            <Alert>
              <AlertDescription>
                Platform payment checkout is not configured. Contact CoovantaOS
                support; no plan will change without verified payment.
              </AlertDescription>
            </Alert>
          )}
          {message && !open && (
            <Alert>
              <AlertDescription role="status">{message}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">Choose your next plan</h2>
        <div className="flex gap-2">
          {(["monthly", "annual"] as const).map((p) => (
            <Button
              type="button"
              key={p}
              variant={period === p ? "default" : "outline"}
              onClick={() => setPeriod(p)}
            >
              {p === "monthly" ? "Monthly" : "Annual"}
            </Button>
          ))}
        </div>
      </div>
      <label className="flex flex-wrap items-center gap-3 text-sm font-medium">
        Promotion code (optional)
        <input
          className="rounded-xl border bg-white p-2 uppercase"
          maxLength={24}
          placeholder="Enter code"
          value={promo}
          onChange={(e) => setPromo(e.target.value.toUpperCase())}
        />
        <span className="text-xs text-slate-600">
          Review your total before checkout.
        </span>
      </label>
      <div className="grid gap-4 lg:grid-cols-3">
        {(["basic", "standard", "premium"] as const).map((t) => {
          const code = `${t}_${period}` as SubscriptionPlan,
            p = SUBSCRIPTION_PLANS[code];
          return (
            <Card
              key={code}
              className={code === currentPlan ? "border-teal-500" : ""}
            >
              <CardHeader>
                <CardTitle>{p.name}</CardTitle>
                <CardDescription>
                  {p.maxMembers === null
                    ? "Unlimited members"
                    : `Up to ${p.maxMembers} members`}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-2xl font-semibold">
                  <OfferPrice plan={code} dashboard />
                  <span className="text-sm font-normal text-slate-500">
                    {" "}
                    / {p.durationDays} days
                  </span>
                </p>
                <ul className="min-h-24 space-y-2 text-sm text-slate-600">
                  {p.features.slice(0, 4).map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                <Button
                  type="button"
                  className="w-full"
                  disabled={
                    busy ||
                    !data ||
                    !!error ||
                    !data.configured ||
                    !!data.organization.scheduled_subscription_plan
                  }
                  onClick={() => select(code)}
                >
                  {code === currentPlan ? "Renew plan" : "Review plan change"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Card id="invoices" className="scroll-mt-24">
        <CardHeader>
          <CardTitle>Subscription payments</CardTitle>
          <CardDescription>
            Verify a payment here if checkout closed before returning. Repeated
            verification cannot activate the same payment twice.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {data?.invoices?.length === 0 && (
            <p className="text-sm text-slate-500">
              No subscription payments yet.
            </p>
          )}
          {data?.invoices?.map((i: any) => (
            <div
              key={i.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {SUBSCRIPTION_PLANS[i.target_plan as SubscriptionPlan]?.name}{" "}
                  ·{" "}
                  {i.original_amount_kobo && (
                    <s className="mr-2 text-slate-500">
                      {money(i.original_amount_kobo)}
                    </s>
                  )}
                  {money(Number(i.amount_kobo))}
                </p>
                <p className="mt-1 break-all font-mono text-xs text-slate-500">
                  {i.reference}
                </p>
                <p className="mt-1 text-xs">
                  {i.mode} · {i.status.replaceAll("_", " ")}
                  {i.effective_start
                    ? " · Effective " +
                      new Date(i.effective_start).toLocaleDateString("en-GB")
                    : ""}
                </p>
                {i.result?.reviewRequired && (
                  <p className="mt-2 text-sm text-amber-800">
                    {i.result.message}
                  </p>
                )}
              </div>
              <a
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold text-blue-700 underline"
                href={"/auth/cooperative/invoice?id=" + i.id}
              >
                View invoice
              </a>
              {(["pending", "review_required"].includes(i.status) ||
                (i.purpose === "subscription" &&
                  i.status === "test" &&
                  !i.result?.applied)) && (
                <div className="flex gap-2">
                  {i.authorization_url && i.status === "pending" && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => go(i.authorization_url)}
                    >
                      Resume checkout
                    </Button>
                  )}
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => verify(i.reference)}
                  >
                    Verify payment
                  </Button>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Review subscription change</DialogTitle>
            <DialogDescription>
              Confirm the price, timing and limits before payment.
            </DialogDescription>
          </DialogHeader>
          {quote ? (
            <div className="space-y-4">
              <p className="font-semibold">
                {
                  SUBSCRIPTION_PLANS[quote.target_plan as SubscriptionPlan]
                    ?.name
                }{" "}
                ·{" "}
                {quote.original_amount_kobo && (
                  <s className="mr-2 text-sm text-slate-500">
                    {money(quote.original_amount_kobo)}
                  </s>
                )}
                {money(quote.amount_kobo)}
              </p>
              <p className="text-sm">{quote.message}</p>
              <p className="text-sm">
                {quote.max_members === null
                  ? "Unlimited members"
                  : `${quote.max_members} members`}{" "}
                ·{" "}
                {quote.max_admins === null
                  ? "Unlimited administrators"
                  : `${quote.max_admins} administrator accounts`}
              </p>
              {quote.change_type === "downgrade" && (
                <Alert>
                  <AlertDescription>
                    Lower plans remove features and reduce limits. Existing
                    member records are preserved. Review the selected plan
                    features before continuing.
                  </AlertDescription>
                </Alert>
              )}
              {quote.lostFeatures?.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                  <p className="font-medium">
                    Features removed when the lower plan starts:
                  </p>
                  <ul className="mt-2 list-disc pl-5">
                    {quote.lostFeatures.map((feature: string) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </div>
              )}
              <ul className="max-h-36 overflow-auto text-sm text-slate-600">
                {quote.features.map((f: string) => (
                  <li className="py-1" key={f}>
                    {f}
                  </li>
                ))}
              </ul>
              {quote.mode === "test" && (
                <Alert>
                  <AlertDescription>
                    Test checkout: a successful test payment does not change
                    your real subscription.
                  </AlertDescription>
                </Alert>
              )}
            </div>
          ) : busy ? (
            <p>Preparing quote…</p>
          ) : null}
          {message && (
            <p role="alert" className="text-sm text-red-700">
              {message}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={busy || !quote} onClick={checkout}>
              {busy ? "Preparing…" : "Continue to Paystack"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
