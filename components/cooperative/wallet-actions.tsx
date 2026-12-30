"use client";
import { useEffect, useRef, useState } from "react";
import { useCheckout } from "@/components/collections/checkout";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Send, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
type Op = {
  id: string;
  status: string;
  reference: string;
  amount: number;
  kind: string;
};
export function CooperativeWalletActions({
  organizationId,
  walletBalance,
  mode,
  managed,
  operations = [],
  intents = [],
  unverifiedTestReferences = [],
}: {
  unverifiedTestReferences?: string[];
  organizationId: string;
  walletBalance: number;
  mode: string;
  managed: boolean;
  operations?: Op[];
  intents?: { id: string; reference: string; amount: number }[];
}) {
  const router = useRouter(),
    [action, setAction] = useState(""),
    [amount, setAmount] = useState(""),
    [description, setDescription] = useState(""),
    [member, setMember] = useState(""),
    [members, setMembers] = useState<
      { id: string; full_name: string; member_id: string }[]
    >([]),
    [banks, setBanks] = useState<{ name: string; code: string }[]>([]),
    [bank, setBank] = useState(""),
    [account, setAccount] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [ready, setReady] = useState<boolean | null>(null);
  const payoutSource = managed ? "Paystack managed by CoovantaOS for this cooperative" : "Your cooperative’s Paystack account";
  const checkout = useCheckout("owner", ready === true, () => router.refresh());
  const requestId = useRef("");
  const recoveredReferences = useRef(new Set<string>());
  const recoveryKey = unverifiedTestReferences.join(",");
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      void (async () => {
        let updated = false;
        const callbackReference = new URL(location.href).searchParams.get(
          "reference",
        );
        for (const reference of recoveryKey
          .split(",")
          .filter(Boolean)
          .slice(0, 5)) {
          if (!alive) break;
          if (
            reference === callbackReference ||
            recoveredReferences.current.has(reference)
          )
            continue;
          recoveredReferences.current.add(reference);
          try {
            const response = await fetch(
              "/api/cooperative/wallet/verify-deposit",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reference }),
              },
            );
            const value = await response.json();
            if (response.ok && value.test && !value.replayed) updated = true;
          } catch {
            /* A saved checkout can still be unpaid; manual verification remains available. */
          }
        }
        if (alive && updated) {
          toast.success("Deposit verified. Wallet balance updated.");
          router.refresh();
        }
      })();
    }, 100);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [recoveryKey, router]);

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/cooperative/paystack-settings", { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        setReady(!!d.settings?.is_enabled && !!d.settings?.has_secret_key);
      })
      .catch(() => {
        if (!abort.signal.aborted) setReady(false);
      });
    return () => abort.abort();
  }, [organizationId]);
  useEffect(() => {
    if (!action) return;
    const abort = new AbortController();
    if (action === "transfer")
      fetch("/api/cooperative/members?organizationId=" + organizationId, {
        signal: abort.signal,
      })
        .then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw Error(d.error);
          setMembers(
            (d.members || []).filter(
              (m: { status: string }) => m.status === "active",
            ),
          );
        })
        .catch((e) => {
          if (e.name !== "AbortError") setError(e.message);
        });
    if (action === "withdraw")
      fetch("/api/cooperative/wallet/banks", { signal: abort.signal })
        .then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw Error(d.error);
          setBanks(d.banks);
        })
        .catch((e) => {
          if (e.name !== "AbortError") setError(e.message);
        });
    return () => abort.abort();
  }, [action, organizationId]);
  useEffect(() => {
    const reference = new URL(location.href).searchParams.get("reference");
    if (!reference) return;
    let alive = true;
    fetch("/api/cooperative/wallet/verify-deposit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        if (alive) {
          toast.success(
            d.message ||
              "Deposit verified and wallet credited after the provider fee",
          );
          history.replaceState(null, "", "/auth/cooperative/wallet");
          router.refresh();
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [router]);
  function open(kind: string) {
    setAction(kind);
    setAmount("");
    setDescription("");
    setError("");
    requestId.current = crypto.randomUUID();
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (action === "deposit" && (await checkout.start(Number(amount))))
        return;
      const r = await fetch(
        "/api/cooperative/wallet/" +
          (action === "deposit"
            ? "initialize-deposit"
            : action === "transfer"
              ? "transfer-to-member"
              : "withdraw"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestId: requestId.current,
            mode, managed,
            amount: Number(amount),
            description,
            memberId: action === "transfer" ? member : undefined,
            bankCode: action === "withdraw" ? bank : undefined,
            accountNumber: action === "withdraw" ? account : undefined,
          }),
        },
      );
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      if (d.authorization_url) {
        window.location.assign(d.authorization_url);
        return;
      }
      toast.success(
        d.message ||
          (action === "transfer"
            ? "Member wallet credited"
            : "Payout status: " + d.status),
      );
      setAction("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to complete request");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  async function verifySavedDeposit(reference: string) {
    setBusy(true);
    try {
      const r = await fetch("/api/cooperative/wallet/verify-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      toast.success(d.message || "Deposit verified");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Payment not yet confirmed");
    } finally {
      setBusy(false);
    }
  }
  async function check(op: Op) {
    setBusy(true);
    try {
      const r = await fetch("/api/cooperative/wallet/withdraw/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: op.id }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      toast.info("Payout status: " + d.status);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Status unavailable");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4">
      {checkout.feedback}
      {error && !action && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            key: "deposit",
            title: "Deposit",
            hint: "Add money to the operating balance",
            icon: ArrowDownLeft,
          },
          {
            key: "withdraw",
            title: mode==="test" ? "Simulate withdrawal" : "Withdraw to bank",
            hint: mode==="test" ? "Test only · No money leaves the account" : ready === false ? "Paystack setup required" : payoutSource,
            icon: ArrowUpRight,
          },
          {
            key: "transfer",
            title: "Transfer to member",
            hint: "Credit an active member’s wallet",
            icon: Send,
          },
        ].map((a) => (
          <button
            key={a.key}
            onClick={() => open(a.key)}
            className="flex items-start gap-3 rounded-2xl border bg-white p-4 text-left transition hover:border-blue-400 focus-visible:outline-2 focus-visible:outline-blue-500"
          >
            <span className="rounded-lg bg-blue-50 p-2.5 text-blue-700">
              <a.icon className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-slate-900">
                {a.title}
              </span>
              <span className="mt-1 block text-xs leading-5 text-slate-500">
                {a.hint}
              </span>
            </span>
          </button>
        ))}
      </div>
      <details className="rounded-xl border bg-white px-4 py-3 text-sm leading-6 text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-900">How bank withdrawals work</summary>
        <p className="mt-2">{mode==="test" ? "This is a simulation. No real withdrawal is possible." : ready ? payoutSource+" must have transfers enabled and enough funds. The wallet reserves the operating amount until Paystack confirms the result." : "You need a Paystack connection with transfers enabled for bank payouts here."}</p>
        <p>Flutterwave, Monnify and Interswitch settle separately. Their deposits do not fund Paystack. Member savings requests return approved funds to the member wallet.</p>
      </details>
      {intents.length>0 && <details className="rounded-xl border bg-white p-4 text-sm">
        <summary className="cursor-pointer font-medium">Check previous deposits ({intents.length})</summary>
        <p className="my-3 text-slate-600">These checkout attempts may have been abandoned or made in another mode. Only verify payments you made. If debited, do not pay again.</p>
      {intents.map((intent) => (
        <div
          key={intent.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50 p-4 text-xs"
        >
          <span>
            Checkout attempt · NGN{" "}
            {Number(intent.amount).toLocaleString()}
            <span className="mt-1 block break-all font-mono text-slate-500">
              {intent.reference}
            </span>
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => verifySavedDeposit(intent.reference)}
          >
            Verify payment
          </Button>
        </div>
      ))}
      </details>}
      {operations
        .filter((o) => o.kind === "payout" && o.status === "pending")
        .map((op) => (
          <div
            key={op.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950"
          >
            <span>
              Pending payout · NGN {Number(op.amount).toLocaleString()}
              <span className="mt-1 block break-all font-mono">
                {op.reference}
              </span>
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => check(op)}
            >
              Check provider status
            </Button>
          </div>
        ))}
      <Dialog
        open={!!action}
        onOpenChange={(v) => !busy && !v && setAction("")}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {action === "deposit"
                ? "Deposit to cooperative wallet"
                : action === "transfer"
                  ? "Transfer to member wallet"
                  : mode==="test" ? "Simulate a bank payout" : "Withdraw to bank account"}
            </DialogTitle>
            <DialogDescription>
              {action === "deposit"
                ? "Confirm your payment in secure checkout. Processing fees depend on your provider."
                : `Available cooperative balance: NGN ${Number(walletBalance).toLocaleString()}`}
            </DialogDescription>
          </DialogHeader>
          {(action === "withdraw" ||
            (action === "deposit" && !checkout.available)) &&
          ready === false ? (
            <div className="space-y-4 rounded-xl border bg-slate-50 p-5 text-sm">
              <p>{action==="withdraw" ? "Bank payouts here require an enabled Paystack connection. Other gateways settle separately." : "No checkout provider is currently enabled."}</p>
              <Button asChild>
                <a href="/settings?tab=payment">Open payment settings</a>
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {action === "deposit" && checkout.picker}
              {action === "transfer" && (
                <div className="space-y-2">
                  <Label htmlFor="wallet-member">Active member</Label>
                  <select
                    id="wallet-member"
                    required
                    value={member}
                    onChange={(e) => setMember(e.target.value)}
                    className="h-10 w-full rounded-md border px-3 text-sm"
                  >
                    <option value="">Select member</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} · {m.member_id}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {action === "withdraw" && (
                <>
                  <div className="rounded-xl bg-blue-50 p-4 text-sm">
                    <strong>{mode==="test"?"Test only · No real money":payoutSource}</strong>
                    <p>{mode==="test"?"Use test bank details only.":"Paystack will receive this transfer request directly. Confirm the bank and number before submitting. A separate Paystack authorisation may be required."}</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="wallet-bank">Bank</Label>
                    <select
                      id="wallet-bank"
                      required
                      value={bank}
                      onChange={(e) => setBank(e.target.value)}
                      className="h-10 w-full rounded-md border px-3 text-sm"
                    >
                      <option value="">Select bank</option>
                      {banks.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="wallet-account">Account number</Label>
                    <Input
                      id="wallet-account"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      required
                      value={account}
                      onChange={(e) =>
                        setAccount(e.target.value.replace(/\D/g, ""))
                      }
                    />
                  </div>
                </>
              )}
              <div className="space-y-2">
                <Label htmlFor="wallet-amount">Amount · NGN</Label>
                <Input
                  id="wallet-amount"
                  type="number"
                  min={action === "deposit" ? 100 : 0.01}
                  max={action === "deposit" ? 100000000 : walletBalance}
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    requestId.current = crypto.randomUUID();
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="wallet-note">Description</Label>
                <Input
                  id="wallet-note"
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <p className="flex gap-2 text-xs leading-5 text-slate-500">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                {action === "withdraw"
                  ? "Payout funds are reserved until the provider confirms success or failure. Do not create another payout while its outcome is pending."
                  : "All balance updates are recorded with a unique request reference."}
              </p>
              <Button
                disabled={busy || (action !== "transfer" && ready === null)}
                type="submit"
                className="w-full"
              >
                {busy
                  ? "Processing…"
                  : action === "deposit"
                    ? "Continue to checkout"
                    : action === "transfer"
                      ? "Confirm member transfer"
                      : mode==="test" ? "Run simulation" : "Submit Paystack payout"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
