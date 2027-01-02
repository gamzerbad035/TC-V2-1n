"use client";
import { useState, useEffect } from "react";
import { ContactCheck } from "@/components/member/contact-check";
import { Copy, Landmark, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Link from "@/components/shared/navigation-link";

const action =
  "my-2 inline-flex items-center rounded-xl border border-blue-200 bg-white px-4 py-2 font-medium text-blue-800 hover:bg-blue-50";
type Status = {
  validation?: "required" | "submitted" | null;
  canChangeEmail?: boolean;
  depositEmail?: string;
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
  const [checking, setChecking] = useState(false);
  const [transfer, setTransfer] = useState("");
  async function checkTransfer() {
    if (checking || owner) return;
    setChecking(true);
    setTransfer("");
    try {
      const r = await fetch("/api/member/wallet/check-bank-transfer", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      const x = await r.json();
      setTransfer(
        x.message || "Could not confirm the payment. Do not transfer again.",
      );
    } catch {
      setTransfer(
        "The check was interrupted. Refresh your wallet before retrying. Do not send money again.",
      );
    } finally {
      setChecking(false);
      onSaved?.();
    }
  }
  const endpoint = owner
    ? "/api/cooperative/member-accounts"
    : "/api/member/virtual-account";
  const [allowBank, authorizeBank] = useState(false);
  const [alt, edit] = useState(""),
    [data, set] = useState<Status>(),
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
            if (d.account || !d.available) say("");
            if (d.validation !== "required") authorizeBank(false);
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
            : {
                consent: confirmed,
                validationConsent: data.validation === "required" && allowBank,
              },
        ),
      });
      const d = await r.json();
      if (!r.ok) {
        if (!owner) {
          check(false);
          set(undefined);
        }
        if (
          !owner &&
          (d.code === "personal_account_ownership" ||
            d.code === "personal_account_issue")
        )
          return;
        throw Error(d.error || "Refresh to check account status.");
      }
      if (r.status === 202) {
        set(undefined);
        say(
          "Bank check submitted. Wait a few minutes before generating your number.",
        );
      } else set({ ...data, ...d });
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
      authorizeBank(false);
      wait(false);
    }
  }
  if (!owner && !data && !message)
    return <div role="status" aria-label="Loading virtual account" className="min-w-0 flex-[1.3_1_21rem] space-y-4 p-6 motion-safe:animate-pulse">
      <div className="h-4 w-32 rounded bg-slate-100"/><div className="h-8 w-44 rounded bg-slate-100"/><div className="h-4 w-40 rounded bg-slate-100"/>
    </div>;
  if (
    !message &&
    (!data || (!owner && !data.account && !data.request && !data.available))
  )
    return null;
  const account = data?.account;
  return (
    <section className={owner ? "my-5 space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-700" : "flex min-w-0 flex-[1.3_1_21rem] flex-col justify-center gap-3 p-5 text-sm leading-6 text-slate-700 sm:p-6"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-semibold text-[#062363]">
        <Landmark size={19} />
        {owner ? "Individual member accounts" : "Virtual account"}
      </h2>
      {!owner && account && (
        <Button type="button" variant="ghost" size="sm" disabled={checking} onClick={checkTransfer}
          className="h-9 rounded-lg px-2 text-xs font-medium text-blue-700 hover:bg-blue-50 hover:text-blue-800"
          title="Check incoming bank transfers from the last 48 hours">
          <RefreshCw aria-hidden size={14} className={checking?"animate-spin":""}/>
          {checking ? "Checking…" : "Refresh deposits"}
        </Button>
      )}
      </div>
      {!owner && data?.request && !account && (
        <div
          role="status"
          className="rounded-xl bg-amber-50 p-3 text-amber-950"
        >
          <strong>{data.request.state}</strong>{" "}
          {data.request.at && new Date(data.request.at).toLocaleString("en-NG")}
          {data.canChangeEmail ? (
            <div className="space-y-2">
              <p>
                We couldn’t match the Paystack customer to your membership. Use
                another email you control for deposits, or contact your
                cooperative. Your sign-in email stays the same.
              </p>
              <label className="block font-medium">
                New deposit email
                <input
                  className="my-1 block w-full max-w-sm rounded-lg border bg-white p-3 text-slate-900"
                  value={alt}
                  placeholder="you@example.com"
                  type="email"
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
              {/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(alt.trim()) && (
                <ContactCheck
                  key={alt}
                  email={alt.trim()}
                  wallet
                  onVerified={() => {
                    edit("");
                    set(undefined);
                    check(false);
                    say(
                      "Email verified. Confirm your consent below to generate your account number.",
                    );
                  }}
                />
              )}
            </div>
          ) : (
            <p>
              {data.validation === "required"
                ? "Paystack requires an additional bank check. Confirm below if you want to continue."
                : data.validation === "submitted"
                  ? "A bank check was requested recently. After Paystack confirms, use Generate Account Number again. Contact your cooperative if the check fails."
                  : data.request.message}
            </p>
          )}
          <Link href="/member/live-support" className={action}>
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
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-600">{account.bank_name}</p>
              <div className="my-1 flex flex-wrap items-center gap-3">
                <p className="select-all text-[1.7rem] font-semibold tracking-[.055em] text-[#09245c] tabular-nums sm:text-3xl">{account.account_number}</p>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Copy account number"
                  title="Copy account number"
                  className="size-9 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(account.account_number);
                      toast.success("Account number copied");
                    } catch {
                      say("Select the account number to copy it.");
                    }
                  }}
                >
                  <Copy size={17} aria-hidden/>
                </Button>
              </div>
              <p className="text-sm text-slate-600 [overflow-wrap:anywhere]">{account.account_name}</p>
            </div>
            {transfer && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-950">{transfer}</p>}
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
            <Link className={action} href="/auth/cooperative/deposit-requests">
              View virtual account requests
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
          data.canChangeEmail ||
          data.request?.state === "Processing" ? null : !data.verified ? (
          <p>
            Check{" "}
            <Link className={action} href="/member/profile">
              your verification status
            </Link>{" "}
            in My profile. Once approved, you can request a personal account for
            bank transfers. Fund Wallet is separate.
          </p>
        ) : (
          <>
            {data.depositEmail && (
              <p className="break-all font-medium">
                Verified deposit email · {data.depositEmail}
              </p>
            )}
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
              {data.validation === "required" && (
                <label className="flex items-start gap-2">
                  <input
                    className="mt-1.5"
                    type="checkbox"
                    checked={allowBank}
                    disabled={busy}
                    onChange={(e) => authorizeBank(e.target.checked)}
                  />
                  I authorise my cooperative to share my BVN, bank code, account
                  number and name with Paystack for this account check. I can
                  still use Fund Wallet without this check.
                </label>
              )}
              <Button
                type="button"
                disabled={
                  busy ||
                  !confirmed ||
                  (data.validation === "required" && !allowBank)
                }
                onClick={save}
              >
                {busy
                  ? "Checking Paystack…"
                  : data.validation === "required"
                    ? "Verify bank details"
                    : "Generate Account Number"}
              </Button>
            </div>
          </>
        ))}
      {message && (
        <p className="rounded-lg bg-slate-50 p-3" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
