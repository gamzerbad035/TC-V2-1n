"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
const money = (v: unknown) =>
  Number(v).toLocaleString("en-NG", { style: "currency", currency: "NGN" });
export function MemberSavingsActivity() {
  const [data, setData] = useState<any>(null),
    [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [target, setTarget] = useState<any>(null),
    [amount, setAmount] = useState(""),
    [reason, setReason] = useState(""),
    [sending, setSending] = useState(false);
  const retry = useRef<{ signature: string; id: string } | null>(null);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const r = await fetch(
          `/api/cooperative/member-savings?q=${encodeURIComponent(search)}&page=${page}`,
          { cache: "no-store", signal },
        );
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        setData(d);
      } catch (e) {
        if (!signal?.aborted)
          setError(
            e instanceof Error ? e.message : "Savings could not be loaded.",
          );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [search, page],
  );
  useEffect(() => {
    const c = new AbortController();
    void load(c.signal);
    return () => c.abort();
  }, [load]);
  async function record() {
    if (sending || !target) return;
    setSending(true);
    setError("");
    const signature = JSON.stringify([target.id, amount, reason]);
    if (retry.current?.signature !== signature)
      retry.current = { signature, id: crypto.randomUUID() };
    try {
      const r = await fetch("/api/cooperative/member-savings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: target.member_id,
          planId: target.id,
          amount: Number(amount),
          reason,
          requestId: retry.current.id,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setNotice(d.message);
      setTarget(null);
      retry.current = null;
      await load();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Contribution could not be recorded.",
      );
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="space-y-6">
      <form
        className="flex flex-wrap gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setSearch(query.trim());
        }}
      >
        <Label className="sr-only" htmlFor="savings-search">
          Find member savings
        </Label>
        <Input
          id="savings-search"
          className="min-w-56 flex-1"
          placeholder="Member ID, member name or savings goal"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={80}
        />
        <Button disabled={loading}>Search</Button>
        <Button
          type="button"
          variant="outline"
          disabled={loading}
          onClick={() => void load()}
        >
          Refresh
        </Button>
      </form>
      {error && !target && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading savings activity…
        </p>
      )}
      {data && (
        <>
          <p className="text-sm text-muted-foreground">
            {data.total} savings goals · Page {page + 1}
          </p>
          <div className="space-y-4">
            {data.plans.map((plan: any) => (
              <article key={plan.id} className="rounded-2xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-semibold">{plan.plan_name}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {plan.member_name} · {plan.member_reference}
                    </p>
                    <p className="mt-3 text-xl font-semibold">
                      {money(plan.current_amount)}{" "}
                      <span className="text-sm font-normal text-muted-foreground">
                        of {money(plan.target_amount)} · {plan.status}
                      </span>
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setTarget(plan);
                      setAmount("");
                      setReason("");
                      setError("");
                      retry.current = null;
                    }}
                  >
                    Record contribution
                  </Button>
                </div>
                <details className="mt-5 border-t pt-4">
                  <summary className="cursor-pointer text-sm font-medium">
                    Savings activity ({plan.savings_transactions.length} recent
                    records)
                  </summary>
                  <div className="mt-3 space-y-3">
                    {plan.savings_transactions.map((tx: any) => (
                      <div
                        key={tx.id}
                        className="rounded-lg bg-muted/40 p-3 text-sm"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <span>
                            {tx.transaction_type === "deposit"
                              ? "Contribution"
                              : "Withdrawal"}{" "}
                            · {money(tx.amount)}
                          </span>
                          <time dateTime={tx.created_at}>
                            {new Date(tx.created_at).toLocaleString("en-GB", {
                              timeZone: "Africa/Lagos",
                            })}
                          </time>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {tx.recorded_by
                            ? "Recorded by cooperative administrator"
                            : "Member activity"}{" "}
                          · {tx.status}
                        </p>
                        {tx.reason && <p className="mt-1">{tx.reason}</p>}
                        <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                          {tx.reference}
                        </p>
                      </div>
                    ))}
                    {!plan.savings_transactions.length && (
                      <p className="text-sm text-muted-foreground">
                        No savings movements recorded.
                      </p>
                    )}
                  </div>
                </details>
              </article>
            ))}
          </div>
          {!data.plans.length && (
            <p className="rounded-xl border p-6 text-muted-foreground">
              No matching member savings goals.
            </p>
          )}
          <div className="flex gap-3">
            <Button
              variant="outline"
              disabled={loading || page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={loading || !data.hasMore}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </>
      )}
      <Dialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open && !sending) setTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record member contribution</DialogTitle>
            <DialogDescription>
              Move funds from {target?.member_name}’s wallet into{" "}
              {target?.plan_name}. Confirm the member has authorized this
              contribution. External payments must first be verified and
              credited to the wallet.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="record-amount">Amount (NGN)</Label>
          <Input
            id="record-amount"
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={sending}
          />
          <Label htmlFor="record-reason">
            Authorization / recording reason
          </Label>
          <Textarea
            id="record-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            minLength={10}
            maxLength={1000}
            disabled={sending}
          />
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <Button
            onClick={record}
            disabled={
              sending ||
              !Number.isFinite(Number(amount)) ||
              Number(amount) <= 0 ||
              reason.trim().length < 10
            }
          >
            {sending ? "Recording…" : "Confirm wallet contribution"}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
