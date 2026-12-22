"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { withdrawalView, withdrawalLabel } from "@/lib/savings-release";
import { memberMoney } from "@/lib/member-dashboard";

const queues = {
  review: "Pending review",
  release: "Ready for release",
  reconcile: "Reconciliation",
  history: "History",
};
const actions = {
  approve: "Approve request",
  reject: "Decline request",
  disburse: "Release to wallet",
};
type View = keyof typeof queues;
type Decision = keyof typeof actions;
type Row = {
  id: string;
  status: string;
  release_destination: string | null;
  amount: number;
  created_at: string;
  reason: string | null;
  rejection_reason: string | null;
  processed_at: string | null;
  members: {
    full_name: string;
    first_name: string;
    last_name: string;
    member_id: string;
  } | null;
  savings_plans: {
    plan_name: string;
    current_amount: number | null;
    target_amount: number;
  } | null;
};
function name(r: Row) {
  return (
    r.members?.full_name ||
    [r.members?.first_name, r.members?.last_name].filter(Boolean).join(" ") ||
    "Member unavailable"
  );
}
function date(value: string) {
  return new Date(value).toLocaleDateString("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
function readView(): View {
  const key = new URLSearchParams(window.location.search).get("view");
  return key && Object.hasOwn(queues, key) ? (key as View) : "review";
}
export function WithdrawalRequestsManager({
  organizationId,
}: {
  organizationId: string;
}) {
  const [rows, setRows] = useState<Row[] | null>(null),
    [view, setView] = useState<View>("review"),
    [term, search] = useState(""),
    [failure, fail] = useState(""),
    [message, notice] = useState(""),
    [decision, select] = useState<{ row: Row; action: Decision } | null>(null),
    [reason, explain] = useState(""),
    [busy, saving] = useState(false),
    [test, setTest] = useState(false);
  const serial = useRef(0),
    lock = useRef(false);
  const load = useCallback(async () => {
    const turn = ++serial.current;
    setRows(null);
    fail("");
    try {
      const res = await fetch("/api/cooperative/withdrawal-requests", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.requests)) throw Error();
      if (turn === serial.current) {
        setRows(data.requests);
        setTest(data.mode === "test");
      }
    } catch {
      if (turn === serial.current)
        fail("Withdrawal requests could not be loaded. Refresh to try again.");
    }
  }, []);
  useEffect(() => {
    setView(readView());
    void load();
    return () => {
      serial.current++;
    };
  }, [load, organizationId]);
  function change(next: View) {
    setView(next);
    search("");
    notice("");
    const url = new URL(window.location.href);
    url.searchParams.set("view", next);
    window.history.replaceState(window.history.state, "", url);
  }
  async function confirm() {
    if (!decision || lock.current) return;
    const { row, action } = decision;
    if (action === "reject" && reason.trim().length < 3) return;
    lock.current = true;
    saving(true);
    notice("");
    try {
      const res = await fetch(
        "/api/cooperative/withdrawal-requests/" + encodeURIComponent(row.id),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            rejection_reason: action === "reject" ? reason.trim() : undefined,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok || data.success !== true)
        throw Error(
          data.error || "Check the request status before trying again.",
        );
      if (action === "approve") change("release");
      notice(
        action === "approve"
          ? "Approved. Review the amount and confirm the separate release to the wallet."
          : action === "reject"
            ? "Request declined."
            : "Release recorded. Check the member’s wallet activity for the entry.",
      );
    } catch (e) {
      notice(
        e instanceof Error &&
          !(e instanceof SyntaxError || e instanceof TypeError)
          ? e.message
          : "The outcome is uncertain. Check request history before trying again.",
      );
    } finally {
      select(null);
      explain("");
      await load();
      saving(false);
      lock.current = false;
    }
  }
  const matches = (rows || []).filter(
    (r) =>
      withdrawalView(r) === view &&
      [name(r), r.members?.member_id, r.savings_plans?.plan_name, r.id]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  return (
    <section className="space-y-4">
      {test && (
        <p className="text-sm text-amber-800">Test mode · Simulated savings</p>
      )}
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Withdrawal status"
      >
        {(Object.keys(queues) as View[]).map((key) => (
          <button
            key={key}
            aria-pressed={view === key}
            onClick={() => change(key)}
            className={
              "rounded-lg border px-3 py-2 text-sm font-medium " +
              (view === key
                ? "border-blue-700 bg-blue-50 text-blue-800"
                : "bg-white text-slate-600")
            }
          >
            {queues[key]} ·{" "}
            {rows ? rows.filter((r) => withdrawalView(r) === key).length : "—"}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          className="max-w-md bg-white"
          aria-label="Find a request"
          placeholder="Member, ID, goal or reference"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <Button variant="outline" disabled={busy} onClick={() => void load()}>
          Refresh
        </Button>
      </div>
      {message && (
        <p
          role="status"
          className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900"
        >
          {message}
        </p>
      )}
      {view === "reconcile" && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          These older requests have no verified wallet destination. Match the
          reference against payment records before resolving them with support.
          Wallet release is disabled.
        </p>
      )}
      {failure ? (
        <p role="alert">{failure}</p>
      ) : !rows ? (
        <p role="status">Loading requests…</p>
      ) : !matches.length ? (
        <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">
          {term
            ? "No requests match your search."
            : "No requests in this queue."}
        </div>
      ) : (
        matches.map((row) => {
          const balance = row.savings_plans?.current_amount;
          const eligible =
            !!row.members &&
            balance != null &&
            Number(balance) >= Number(row.amount) &&
            Number(row.amount) > 0;
          const button = (action: Decision) => (
            <Button
              size="sm"
              disabled={busy || (!eligible && action !== "reject")}
              variant={action === "reject" ? "outline" : "default"}
              onClick={() => {
                explain("");
                select({ row, action });
              }}
            >
              {actions[action]}
            </Button>
          );
          return (
            <article
              key={row.id}
              className="space-y-3 rounded-xl border bg-white p-4 text-sm sm:p-5"
            >
              <header className="flex flex-wrap justify-between gap-3">
                <div className="min-w-0 break-words">
                  <h2 className="font-semibold">
                    {name(row)} · {row.members?.member_id}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {row.savings_plans?.plan_name || "Goal unavailable"} ·{" "}
                    {date(row.created_at)}
                  </p>
                </div>
                <div>
                  <p className="text-lg font-semibold tabular-nums">
                    {memberMoney(Number(row.amount))}
                  </p>
                  <p className="text-xs text-slate-600">
                    {withdrawalLabel(row)}
                  </p>
                </div>
              </header>
              {row.reason && <p className="break-words">{row.reason}</p>}
              {row.rejection_reason && (
                <p className="break-words text-red-800">
                  Reason for declining · {row.rejection_reason}
                </p>
              )}
              <p className="break-all text-xs text-slate-500">
                Reference · {row.id}
                {row.processed_at && " · Updated " + date(row.processed_at)}
              </p>
              {(view === "release" || view === "review") && (
                <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                  <span className="mr-auto">
                    Goal balance ·{" "}
                    {balance == null
                      ? "Unavailable"
                      : memberMoney(Number(balance))}
                  </span>
                  {view === "review" ? (
                    <>
                      {button("reject")}
                      {button("approve")}
                    </>
                  ) : (
                    button("disburse")
                  )}
                  {!eligible && (
                    <p className="w-full text-amber-800">
                      Verify the member and sufficient goal balance before
                      proceeding.
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })
      )}
      <Dialog
        open={!!decision}
        onOpenChange={(open) => {
          if (!open && !busy) select(null);
        }}
      >
        <DialogContent>
          {decision && (
            <>
              <DialogHeader>
                <DialogTitle>{actions[decision.action]}</DialogTitle>
                <DialogDescription>
                  {name(decision.row)} · {decision.row.members?.member_id} ·{" "}
                  {decision.row.savings_plans?.plan_name}
                </DialogDescription>
              </DialogHeader>
              <p className="text-2xl font-semibold">
                {memberMoney(Number(decision.row.amount))}
              </p>
              {decision.action === "reject" ? (
                <label className="space-y-2 text-sm">
                  Reason shown to the member
                  <textarea
                    className="block w-full rounded-lg border p-3"
                    maxLength={2000}
                    value={reason}
                    onChange={(e) => explain(e.target.value)}
                  />
                </label>
              ) : (
                <p className="text-sm">
                  {decision.action === "approve"
                    ? "The funds stay reserved in the goal until a separate wallet release is confirmed."
                    : "This moves the amount from the goal to this member’s wallet immediately. It can override a withdrawal date or target lock. No bank transfer is made."}
                </p>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => select(null)}
                >
                  Cancel
                </Button>
                <Button
                  disabled={
                    busy ||
                    (decision.action === "reject" && reason.trim().length < 3)
                  }
                  onClick={confirm}
                >
                  {busy ? "Saving…" : actions[decision.action]}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
