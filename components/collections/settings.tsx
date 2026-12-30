"use client";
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
  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-[#062363] p-5 text-white sm:p-7">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-cyan-200">
          <CreditCard size={18} />
          Wallet deposits
        </div>
        <h2 className="mt-3 text-xl font-semibold">
          Connect a payment provider
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100">
          Enable a provider for your cooperative. Members choose My Wallet → Fund Wallet,
          enter an amount and pay. Each checkout identifies the member automatically.
          No shared bank account is required.
        </p>
        <details className="mt-4 rounded-xl bg-white/10 p-4 text-sm">
          <summary className="cursor-pointer font-medium">
            No merchant account or keys yet?
          </summary>
          <ol className="ml-4 mt-3 list-decimal space-y-2 leading-6">
            <li>
              You can continue using the cooperative workspace and return here
              later.
            </li>
            <li>
              Open a merchant account in the cooperative’s name and complete the
              provider’s verification.
            </li>
            <li>
              Use your own credentials in Settings → Payment. Test before going live. If payments are already live, avoid replacing live keys to run a test. Never share a
              secret in chat.
            </li>
          </ol>
          <Link
            className="mt-3 inline-flex items-center gap-1 underline"
            href="/auth/cooperative/support"
          >
            Get setup help <ChevronRight size={16} />
          </Link>
        </details>
      </section>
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
          <PaystackSettingsForm key={keyRevision} organizationId={org} onSaved={() => {
            refreshBank(n => n + 1);
            reset(n => n + 1);
          }} />
          <MemberAccounts owner key={"accounts"+bankRevision} onSaved={()=>refreshKeys(n=>n+1)}/>
          <CooperativeReceivingAccount key={bankRevision} organizationId={org} />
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
        Bank withdrawals use only the Paystack connection assigned to this cooperative. Flutterwave, Monnify and Interswitch settle deposits with their own merchants. Check settlement and available payout funds separately. Subscription billing is independent.
      </p>
    </div>
  );
}
