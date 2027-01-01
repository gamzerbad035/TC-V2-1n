"use client";
import type { Policy } from "@/lib/enrolment";
import { useEffect, useState } from "react";
import {
  gateways,
  type Connection,
  type Gateway,
} from "@/lib/collections/options";
import { useCheckout, begin, send } from "./checkout";
import { MemberAccounts } from "./member-accounts";
import { CooperativeReceivingAccount } from "@/components/cooperative/receiving-account";
import { PaystackSettingsForm } from "@/components/cooperative/paystack-settings-form";
import { Button } from "@/components/ui/button";
import Link from "@/components/shared/navigation-link";
import { CreditCard, ChevronRight, ShieldCheck } from "lucide-react";
const endpoint = "/api/collections/connections";
export function CollectionSettings({ org }: { org: string }) {
  const [keyRevision, refreshKeys] = useState(0);
  const [bankRevision, refreshBank] = useState(0);
  const [rows, setRows] = useState<Connection[]>([]),
    [live, allow] = useState(false);
  const [chosen, choose] = useState<Gateway | "paystack">("paystack");
  const [mode, setMode] = useState<"sandbox" | "live">("sandbox");
  const [busy, wait] = useState(false),
    [confirmed, confirm] = useState(false),
    [error, fail] = useState(""),
    [message, say] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [loaded, ready] = useState(false),
    [revision, reset] = useState(0);
  const [policy, setPolicy] = useState<Policy>(),
    [warning, setWarning] = useState(""),
    [saving, save] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/cooperative/enrolment", { cache: "no-store" })
      .then((r) => r.json())
      .then((x) => {
        if (active) {
          setPolicy(x.policy);
          setWarning(x.error || "");
        }
      })
      .catch(() => {
        if (active)
          setWarning("Could not load payment status. Refresh this page.");
      });
    return () => {
      active = false;
    };
  }, [revision, keyRevision]);
  async function update(action: string, value?: boolean) {
    if (
      !window.confirm(
        action === "bvn"
          ? value
            ? "Require an 11-digit BVN on new applications? Owners can reveal the full number."
            : "Stop collecting BVNs on new applications? Existing submissions are unchanged."
          : action === "cancel"
            ? "Cancel this request?"
            : "Send this request to the Administrative team? Your current connection will remain unchanged.",
      )
    )
      return;
    save(true);
    setWarning("");
    try {
      const r = await fetch("/api/cooperative/enrolment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ org, action, value, confirm: true }),
      });
      const x = await r.json();
      if (!r.ok) throw Error(x.error);
      setPolicy(x.policy);
    } catch (e) {
      setWarning(e instanceof Error ? e.message : "Check your connection.");
    } finally {
      save(false);
    }
  }
  const sandbox = useCheckout("sandbox", false, () => {});
  useEffect(() => {
    let active = true;
    send(endpoint)
      .then((d) => {
        if (active) {
          setRows(d.connections);
          allow(d.live);
          ready(true);
        }
      })
      .catch(() => {
        if (active)
          fail("Could not load checkout connections. Refresh this page.");
      });
    return () => {
      active = false;
    };
  }, [revision]);
  const existing = rows.find(
    (c) => c.gateway === chosen && c.environment === mode,
  );
  function clear() {
    setFields({});
    confirm(false);
    fail("");
    say("");
  }
  async function change(action: string, keys?: object) {
    wait(true);
    fail("");
    say("");
    try {
      if (action === "test" && existing) {
        await begin("sandbox", existing, 100);
        return;
      }
      const result = await send(endpoint, {
        action,
        keys,
        gateway: chosen,
        environment: mode,
        id: existing?.id,
        confirm: confirmed,
      });
      setFields({});
      ready(false);
      say(result.message);
      confirm(false);
      reset((n) => n + 1);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unable to save credentials.");
    } finally {
      wait(false);
    }
  }
  const info = chosen === "paystack" ? null : gateways[chosen];
  if (!policy)
    return (
      <p role="status" className="rounded-xl border p-5">
        {warning || "Checking payment setup…"}
      </p>
    );
  const guide = (
    <div className="space-y-4">
      <section className="rounded-2xl bg-[#062363] p-6 text-white">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-cyan-200">
          <CreditCard size={18} />
          Step after cooperative approval
        </div>
        <h2 className="mt-3 text-xl font-semibold">
          {policy.ready
            ? "Ready to invite members"
            : !policy.approved
              ? "Awaiting Administrative approval"
              : !policy.subscribed
                ? "Renew your subscription"
                : policy.simulated
                  ? "Test mode · enrolment paused"
                  : "Connect live payments to invite members"}
        </h2>
        <p className="my-2 text-sm leading-6 text-blue-100">
          {policy.ready
            ? "Members can now apply. Review each full application under Membership approvals."
            : "New applications, invitations and approvals are paused. Existing members keep their access."}
        </p>
        {policy.ready && (
          <Link
            className="text-sm font-semibold underline"
            href="/auth/cooperative/invitations"
          >
            Invite members →
          </Link>
        )}
      </section>
      {warning && (
        <p role="alert" className="text-sm text-red-700">
          {warning}
        </p>
      )}
      {policy.approved && (
        <>
          <section className="grid gap-3 rounded-2xl border bg-white p-5 text-sm leading-6 text-slate-700">
            <h3 className="text-base font-semibold text-blue-950">
              {policy.managed ? "Managed payments" : "Payment setup"}
            </h3>
            {policy.managed ? (
              <p>
                Your connection is managed by the Administrative team. You can
                request a move to your own gateway. Keep using the current setup
                until settlement and existing deposit numbers have been checked.
              </p>
            ) : (
              <ol className="ml-5 list-decimal space-y-2">
                <li>
                  Choose a provider below. Complete merchant verification in
                  your cooperative’s name.
                </li>
                <li>
                  Copy matching keys from your provider’s developer settings
                  into the secure fields. Follow the provider instructions below
                  for callbacks. Never send keys by chat or email.
                </li>
                <li>
                  Test before launch, then save and enable live credentials.
                  Test keys cannot unlock enrolment. Keep live wallets out of
                  test mode.
                </li>
              </ol>
            )}
            <p>
              Paystack supports withdrawals and eligible personal deposit
              numbers. Connect the webhook and enable individual accounts.
              Flutterwave, Monnify and Interswitch support checkout only.
            </p>
            {policy.request ? (
              <div className="rounded-lg bg-amber-50 p-3">
                <p role="status">
                  {policy.request === "own"
                    ? "Switch to own gateway"
                    : "Managed setup"}{" "}
                  requested · Awaiting Administrative review
                </p>
                <Button
                  variant="link"
                  disabled={saving}
                  onClick={() => update("cancel")}
                >
                  Cancel request
                </Button>
              </div>
            ) : policy.managed || (!policy.paystack && !policy.checkout) ? (
              <div>
                <Button
                  disabled={saving}
                  variant="outline"
                  onClick={() => update(policy.managed ? "own" : "managed")}
                >
                  {policy.managed
                    ? "Request my own gateway"
                    : "No keys? Request managed setup"}
                </Button>
              </div>
            ) : null}
            <Link
              className="inline-flex items-center text-blue-700"
              href="/auth/cooperative/support"
            >
              Get setup help <ChevronRight size={16} />
            </Link>
          </section>
          <section className="rounded-2xl border bg-white p-5 text-sm">
            <label className="flex items-center gap-3 font-semibold">
              <input
                type="checkbox"
                className="size-4"
                checked={policy.bvn}
                disabled={saving}
                onChange={(e) => update("bvn", e.target.checked)}
              />
              Require BVN on new membership applications
            </label>
            <p className="mt-2 leading-6 text-slate-600">
              Enable only when needed for membership checks. Members consent
              before submission. The number is encrypted and owners can reveal
              it in the full application. Each view is logged. This does not
              validate a BVN with a bank.
            </p>
          </section>
        </>
      )}
    </div>
  );
  if (!policy.approved || policy.managed || policy.request === "managed")
    return (
      <div className="space-y-5">
        {guide}
        {policy.managed && policy.paystack && (
          <MemberAccounts owner onSaved={() => refreshKeys((n) => n + 1)} />
        )}
      </div>
    );
  return (
    <div className="space-y-5">
      {guide}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {(["paystack", "flutterwave", "monnify", "interswitch"] as const).map(
          (g) => {
            const current = rows.find(
              (c) => c.gateway === g && c.environment === "live",
            );
            return (
              <button
                type="button"
                key={g}
                disabled={busy}
                aria-pressed={chosen === g}
                onClick={() => {
                  clear();
                  choose(g);
                  setMode("sandbox");
                }}
                className={`min-w-0 rounded-xl border p-3 text-left text-sm font-semibold ${g === chosen ? "border-blue-600 bg-blue-50 text-blue-800" : "bg-white text-slate-800"}`}
              >
                {g === "paystack" ? "Paystack" : gateways[g].name}
                <span className="mt-1 block text-xs font-normal">
                  {g === "paystack"
                    ? "Checkout & banking"
                    : !loaded
                      ? "Checking…"
                      : current?.enabled
                        ? "Live deposits on"
                        : current
                          ? "Live deposits off"
                          : rows.some((c) => c.gateway === g)
                            ? "Sandbox saved"
                            : "Not connected"}
                </span>
              </button>
            );
          },
        )}
      </div>
      {sandbox.feedback}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          {message}
        </p>
      )}
      {!info ? (
        <>
          <PaystackSettingsForm
            key={keyRevision}
            organizationId={org}
            onSaved={() => {
              refreshBank((n) => n + 1);
              reset((n) => n + 1);
            }}
          />
          <MemberAccounts
            owner
            key={"accounts" + bankRevision}
            onSaved={() => refreshKeys((n) => n + 1)}
          />
          <CooperativeReceivingAccount
            key={bankRevision}
            organizationId={org}
          />
        </>
      ) : (
        <section className="space-y-4 rounded-2xl border bg-white p-5 text-sm">
          <h2 className="text-lg font-semibold">{info.name} checkout</h2>
          <div className="flex gap-2">
            {(["sandbox", "live"] as const).map((m) => (
              <Button
                type="button"
                variant={m === mode ? "default" : "outline"}
                key={m}
                disabled={busy}
                aria-pressed={m === mode}
                onClick={() => {
                  clear();
                  setMode(m);
                }}
              >
                {m === "live" ? "Live" : "Sandbox"}
              </Button>
            ))}
          </div>
          <p className="leading-6 text-slate-600">
            {mode === "sandbox"
              ? "Use test credentials only. The ₦100 simulation does not change wallet balances."
              : "Use the cooperative’s production credentials. Saving a replacement turns off new deposits until you enable it again."}{" "}
            <a
              href={info.site}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-blue-700 underline"
            >
              Provider instructions
            </a>
          </p>
          {chosen === "interswitch" && (
            <p className="text-slate-600">
              Use an NGN-only WebPAY item. The verified gross amount is credited
              and the cooperative covers merchant fees.
            </p>
          )}
          {existing && (
            <div className="space-y-3 rounded-xl bg-slate-50 p-4">
              <p className="flex items-center gap-2 font-medium">
                <ShieldCheck size={17} />
                {mode === "sandbox"
                  ? "Sandbox credentials saved"
                  : existing.enabled
                    ? "Live checkout is on"
                    : "Live checkout is off"}
              </p>
              {mode === "sandbox" ? (
                <Button
                  type="button"
                  disabled={busy || !loaded}
                  onClick={() => change("test")}
                >
                  Test with simulated ₦100
                </Button>
              ) : existing.enabled ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !loaded}
                  onClick={() => change("disable")}
                >
                  Disable live checkout
                </Button>
              ) : (
                <>
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={confirmed}
                      onChange={(e) => confirm(e.target.checked)}
                    />
                    I have tested this setup and confirmed that the NGN
                    settlement account belongs to this cooperative. I understand
                    that deposits settle with this merchant and do not fund the
                    Paystack payout account.
                  </label>
                  <Button
                    type="button"
                    disabled={busy || !loaded || !confirmed || !live}
                    onClick={() => change("enable")}
                  >
                    Enable live checkout
                  </Button>
                </>
              )}
            </div>
          )}
          {mode === "live" && !live ? (
            <p className="rounded-xl bg-amber-50 p-3">
              Live connections require cooperative approval and a live wallet on
              the production site. A Paystack test key keeps the wallet in test
              mode.
            </p>
          ) : (
            <div key={chosen + mode + revision} className="space-y-3">
              {info.fields.map(([key, title]) => (
                <label key={key} className="block font-medium">
                  {title}
                  <input
                    autoComplete="new-password"
                    type="password"
                    disabled={busy || !loaded}
                    value={fields[key] || ""}
                    onChange={(e) =>
                      setFields({ ...fields, [key]: e.target.value })
                    }
                    className="mt-1 block w-full rounded-xl border bg-white px-3 py-3"
                    placeholder={
                      existing
                        ? "Enter replacement value"
                        : "Enter " + title.toLowerCase()
                    }
                  />
                </label>
              ))}
              <Button
                type="button"
                disabled={busy || !loaded}
                onClick={() => {
                  if (
                    existing &&
                    !window.confirm(
                      "Replace these credentials? New live checkouts for this connection will stay off until enabled.",
                    )
                  )
                    return;
                  void change("save", fields);
                }}
              >
                {busy
                  ? "Please wait…"
                  : existing
                    ? "Replace credentials"
                    : "Save credentials"}
              </Button>
            </div>
          )}
        </section>
      )}
      <p className="text-xs leading-5 text-slate-600">
        Bank withdrawals use only the Paystack connection assigned to this
        cooperative. Flutterwave, Monnify and Interswitch settle deposits with
        their own merchants. Check settlement and available payout funds
        separately. Subscription billing is independent.
      </p>
    </div>
  );
}
