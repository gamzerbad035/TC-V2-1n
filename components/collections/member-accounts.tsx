"use client";
import { useState, useEffect } from "react";
import { Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "@/components/shared/navigation-link";

type Status = {
  request?: { state: string; message: string; at?: string } | null;
  available?: boolean;
  enabled?: boolean;
  revision?: string;
  verified?: boolean;
  managed?: boolean;
  account?: { bank_name: string; account_name: string; account_number: string };
};
export function MemberAccounts({
  owner = false,
  onSaved,
}: {
  owner?: boolean;
  onSaved?: () => void;
}) {
  const endpoint = owner
    ? "/api/cooperative/member-accounts"
    : "/api/member/virtual-account";
  const [data, set] = useState<Status>(),
    [confirmed, check] = useState(false),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  useEffect(() => {
    if (busy || (owner && data)) return;
    let ctrl = new AbortController();
    const refresh = () => {
      ctrl.abort();
      ctrl = new AbortController();
      const { signal } = ctrl;
      fetch(endpoint, { cache: "no-store", signal })
        .then(async (r) => {
          if (!r.ok) throw Error();
          const d = await r.json();
          if (!signal.aborted) {
            set(d);
            if (d.account || d.request || !d.available) say("");
          }
        })
        .catch(() => {
          if (!signal.aborted) {
            if (!owner) set({ available: false });
            say(
              "Could not check deposit numbers. Refresh the wallet before making a bank transfer.",
            );
          }
        });
    };
    if (!data) refresh();
    window.addEventListener("focus", refresh);
    return () => {
      ctrl.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [endpoint, busy, owner, !!data]);
  async function save() {
    if (!data || busy) return;
    wait(true);
    say("");
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          owner
            ? { revision: data.revision, enabled: !data.enabled, confirmed }
            : { consent: confirmed },
        ),
      });
      const d = await r.json();
      if (!r.ok) {
        if (!owner) set(undefined);
        throw Error(d.error || "Refresh to check account status.");
      }
      set({ ...data, ...d });
      check(false);
      onSaved?.();
      if (owner)
        say(
          d.enabled
            ? "Members can now request numbers."
            : "New requests are paused.",
        );
    } catch (e) {
      say(
        e instanceof Error
          ? e.message
          : "Check the wallet before trying again.",
      );
    } finally {
      wait(false);
    }
  }
  if (
    !message &&
    (!data || (!owner && !data.account && !data.request && !data.available))
  )
    return null;
  const account = data?.account;
  return (
    <section className="my-5 space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-700">
      <h2 className="flex items-center gap-2 text-base font-semibold text-[#062363]">
        <Landmark size={19} />
        {owner ? "Individual member accounts" : "Your personal deposit number"}
      </h2>
      {!owner && data?.request && !account && (
        <div
          role="status"
          className="rounded-xl bg-amber-50 p-3 text-amber-950"
        >
          <strong>{data.request.state}</strong>{" "}
          {data.request.at && new Date(data.request.at).toLocaleString("en-NG")}
          <p>{data.request.message}</p>
          <Link href="/member/live-support" className="underline">
            Contact your cooperative
          </Link>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => set(undefined)}
          >
            Refresh status
          </Button>
        </div>
      )}
      {data &&
        (account ? (
          <>
            <div className="rounded-xl bg-blue-50 p-4">
              <p>{account.bank_name}</p>
              <p className="text-2xl font-semibold tracking-wider">
                {account.account_number}
              </p>
              <p>{account.account_name}</p>
              <Button
                type="button"
                className="mt-3"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(account.account_number);
                    say("Copied.");
                  } catch {
                    say("Select the number above to copy it.");
                  }
                }}
              >
                Copy number
              </Button>
            </div>
            <p>
              Check the name before sending. Verified transfers credit your
              member wallet after fees. Use Savings or My loans separately to
              apply the funds.
            </p>
          </>
        ) : owner ? (
          <>
            <p>
              Members can request a unique Paystack account number after
              verification. Verified transfers credit their own wallet
              automatically. Checkout remains available separately.
            </p>
            {!data.available ? (
              <p className="rounded-lg bg-slate-50 p-3">
                Requires enabled live Paystack on the production portal. Test
                wallets cannot receive real bank transfers.
              </p>
            ) : (
              !data.enabled && (
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={busy}
                    className="mt-1.5"
                    onChange={(e) => check(e.target.checked)}
                  />
                  I confirmed Paystack approval for dedicated accounts and
                  configured this cooperative’s webhook below. Each member must
                  consent separately.
                </label>
              )
            )}
            <Link
              className="block font-medium text-blue-700 underline"
              href="/auth/cooperative/deposit-requests"
            >
              View member deposit requests
            </Link>
            {data.enabled && (
              <p>
                Pausing new requests leaves issued numbers and verified payments
                in place.
              </p>
            )}
            {(data.available || data.enabled) && (
              <Button
                type="button"
                disabled={busy || (!data.enabled && !confirmed)}
                onClick={save}
              >
                {busy
                  ? "Saving…"
                  : data.enabled
                    ? "Pause new requests"
                    : "Enable member requests"}
              </Button>
            )}
          </>
        ) : !data.available ||
          data.request?.state === "Processing" ? null : !data.verified ? (
          <p>
            Check{" "}
            <Link className="text-blue-700 underline" href="/member/profile">
              your verification status
            </Link>{" "}
            in My profile. Once approved, you can request a personal account for
            bank transfers. Fund Wallet is separate.
          </p>
        ) : (
          <details>
            <summary className="cursor-pointer font-medium text-blue-700">
              Set up bank transfers (optional)
            </summary>
            <div className="mt-3 space-y-3">
              <p>
                Identity verified. Paystack checks eligibility separately before
                issuing your own number. You can use Fund Wallet without one.
              </p>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1.5"
                  disabled={busy}
                  checked={confirmed}
                  onChange={(e) => check(e.target.checked)}
                />
                I authorise my cooperative to share my name, email, phone and
                membership reference with Paystack to create a dedicated deposit
                account.
              </label>
              <Button
                type="button"
                disabled={busy || !confirmed}
                onClick={save}
              >
                {busy ? "Checking Paystack…" : "Request deposit number"}
              </Button>
            </div>
          </details>
        ))}
      {message && (
        <p className="rounded-lg bg-slate-50 p-3" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
