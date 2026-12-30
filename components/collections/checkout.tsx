"use client";
import { useState, useCallback, useEffect, useRef } from "react";
import {
  gateways,
  approvedDestination,
  type Connection,
  type Direction,
  type Gateway,
} from "@/lib/collections/options";
import { money } from "@/lib/reporting/records";
import { memberDate } from "@/lib/member-directory";

type Scope = "member" | "owner" | "sandbox";
type Pending = {
  reference: string;
  gateway: Gateway;
  amount: number;
  created_at: string;
};
const endpoint = "/api/collections/checkout";
export async function send(url: string, body?: object) {
  const res = await fetch(url, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw Error(
      data?.error || "Could not reach the payment service. Please retry.",
    );
  return data;
}
export async function begin(scope: Scope, c: Connection, amount: number) {
  const result = await send(endpoint, {
    action: "start",
    scope,
    connection: c.id,
    amount,
  });
  const { url, fields }: Direction = result.destination;
  if (!approvedDestination(c.gateway, scope === "sandbox", url))
    throw Error("Unexpected payment destination.");
  if (c.gateway !== "interswitch") {
    window.location.assign(url);
    return;
  }
  const form = document.createElement("form");
  form.method = "POST";
  form.action = url;
  for (const [name, value] of Object.entries(fields || {})) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
  form.remove();
}

export function useCheckout(
  scope: Scope,
  paystack: boolean,
  refresh: () => void,
) {
  const [loading, setLoading] = useState(true);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selected, select] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [page, go] = useState(0),
    [more, setMore] = useState(false),
    [revision, reload] = useState(0);
  const [checking, check] = useState(false),
    [message, notice] = useState(""),
    [error, warn] = useState("");
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);
  const verify = useCallback(
    async (reference: string) => {
      check(true);
      warn("");
      notice("");
      try {
        const data = await send(endpoint, {
          scope,
          reference,
          action: "verify",
        });
        notice(data.message);
        go(0);
        reload((x) => x + 1);
        const u = new URL(window.location.href);
        u.searchParams.delete("checkout");
        history.replaceState(history.state, "", u.href);
        refreshRef.current();
      } catch (e) {
        warn(
          e instanceof Error
            ? e.message
            : "Check the payment before trying again.",
        );
      } finally {
        check(false);
      }
    },
    [scope],
  );
  const once = useRef("");
  useEffect(() => {
    const ref = new URLSearchParams(location.search).get("checkout");
    if (ref && /^CV[A-F0-9]{32}$/.test(ref) && ref !== once.current) {
      once.current = ref;
      void verify(ref);
    }
  }, [verify]);
  useEffect(() => {
    let active = true;
    send(endpoint + "?scope=" + scope + "&page=" + page)
      .then((d) => {
        if (active) {
          setLoading(false);
          setConnections(d.options);
          setPending(d.pending);
          setMore(d.more);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
        if (active)
          warn(
            "Additional payment methods could not be loaded. Refresh before retrying a payment.",
          );
      });
    return () => {
      active = false;
    };
  }, [scope, page, revision]);
  const value = selected || (paystack ? "paystack" : connections[0]?.id || "");
  const current = connections.find((c) => c.id === value);
  const picker = connections.length > 0 && (
    <label className="block space-y-2 text-sm font-medium">
      Payment provider
      <select
        className="block w-full rounded-xl border bg-white px-3 py-2.5"
        value={value}
        onChange={(e) => select(e.target.value)}
      >
        {paystack && <option value="paystack">Paystack</option>}
        {connections.map((c) => (
          <option key={c.id} value={c.id}>
            {gateways[c.gateway].name}
          </option>
        ))}
      </select>
      <span className="block text-xs font-normal text-slate-600">
        {current?.gateway === "interswitch"
          ? "The wallet receives the verified amount. Your cooperative covers merchant fees."
          : "The wallet receives the verified amount after processing fees."}
      </span>
    </label>
  );
  const feedback = (checking ||
    error ||
    message ||
    pending.length > 0 ||
    page > 0) && (
    <div className="my-4 space-y-2 rounded-2xl border bg-white p-4 text-sm text-slate-800">
      {checking && <p role="status">Verifying payment…</p>}
      {error && (
        <p role="alert" className="text-amber-900">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-emerald-800">
          {message}
        </p>
      )}
      {(pending.length > 0 || page > 0) && (
        <details>
          <summary className="cursor-pointer font-medium">
            Check previous{" "}
            {scope === "sandbox" ? "sandbox attempts" : "payments"}
          </summary>
          <p className="py-2 text-xs text-slate-600">
            Only check a payment you made. Ignore abandoned attempts. If you
            were debited, keep the reference and do not pay again.
          </p>
          {pending.map((p) => (
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t py-3"
              key={p.reference}
            >
              <div className="min-w-0">
                {gateways[p.gateway]?.name} · {money(p.amount)} ·{" "}
                {memberDate(p.created_at)}
                <p className="break-all text-xs text-slate-500">
                  {p.reference}
                </p>
              </div>
              <button
                type="button"
                disabled={checking}
                className="font-medium text-blue-700"
                onClick={() => verify(p.reference)}
              >
                Check payment
              </button>
            </div>
          ))}
          <div className="flex gap-4">
            {page > 0 && (
              <button type="button" onClick={() => go(page - 1)}>
                Newer
              </button>
            )}
            {more && (
              <button type="button" onClick={() => go(page + 1)}>
                Older
              </button>
            )}
          </div>
        </details>
      )}
    </div>
  );
  return {
    feedback,
    picker,
    current,
    loading,
    available: paystack || connections.length > 0,
    async start(amount: number) {
      if (current) {
        await begin(scope, current, amount);
        return true;
      }
      if (!paystack || value !== "paystack")
        throw Error("Select an available payment method.");
      return false;
    },
  };
}
