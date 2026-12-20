"use client";
import { useState, useMemo } from "react";
import { ArrowDownLeft, ArrowUpRight, Search, ArrowRight } from "lucide-react";
import Link from "@/components/shared/navigation-link";
import { Button } from "@/components/ui/button";
import { ExportButton } from "./export-button";
import { type Entry, day, label, money, total } from "@/lib/reporting/records";
const field =
  "h-10 min-w-0 rounded-xl border bg-white px-3 text-sm text-slate-700 focus:outline-blue-600";
const pageSize = 15;
export function MemberLedger({
  entries,
  balance,
  mode,
  canExport,
}: {
  entries: Entry[];
  balance: number;
  mode: string;
  canExport: boolean;
}) {
  const [q, search] = useState(""),
    [type, choose] = useState(""),
    [status, filter] = useState(""),
    [index, go] = useState(0);
  const { types, statuses, deposits, repayments } = useMemo(
    () => ({
      types: [...new Set(entries.map((r) => r.type))].sort(),
      statuses: [...new Set(entries.map((r) => r.status))].sort(),
      deposits: total(
        entries.filter((r) => r.status === "completed" && r.type === "deposit"),
        (r) => r.amount,
      ),
      repayments: total(
        entries.filter(
          (r) => r.status === "completed" && r.type === "loan_repayment",
        ),
        (r) => r.amount,
      ),
    }),
    [entries],
  );
  const list = entries.filter(
    (e) =>
      (!type || e.type === type) &&
      (!status || e.status === status) &&
      [e.name, e.code, e.ref]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const page = Math.min(
    index,
    Math.max(0, Math.ceil(list.length / pageSize) - 1),
  );
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          Member transactions
        </h1>
        {canExport && (
          <ExportButton
            type="member-transactions"
            mode={mode}
            title="Export all member entries"
          />
        )}
      </header>
      {mode === "test" && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Test mode · Only simulated member transactions appear here.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm leading-6 text-slate-600">
        <p className="max-w-2xl">
          Track deposits, repayments and savings movements in member wallets.
          Assign verified bank transfers in the cooperative wallet.
        </p>
        <Link
          href="/auth/cooperative/wallet#receipts"
          className="inline-flex items-center gap-2 font-medium text-blue-700"
        >
          Bank transfer receipts <ArrowRight size={16} />
        </Link>
      </div>
      <dl className="grid gap-4 md:grid-cols-3">
        {[
          ["Member wallet balance", balance, "Available across all members"],
          ["Deposits", deposits, "Completed credits after fees"],
          ["Loan repayments", repayments, "Paid from member wallets"],
        ].map(([name, v, note], i) => (
          <div
            key={name}
            className={
              "rounded-[20px] border p-5 " +
              (i ? "bg-white" : "bg-[#062363] text-white")
            }
          >
            <dt className="text-sm">{name}</dt>
            <dd className="mt-3 text-2xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]">
              {money(Number(v))}
            </dd>
            <dd
              className={
                "mt-2 text-xs " + (i ? "text-slate-500" : "text-blue-100")
              }
            >
              {note}
            </dd>
          </div>
        ))}
      </dl>
      <section className="rounded-[20px] border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="font-semibold text-[#062363]">
            Wallet history{" "}
            <span className="text-sm font-normal text-slate-500">
              ({list.length})
            </span>
          </h2>
          <div
            className="flex min-w-0 flex-wrap gap-2"
            onChangeCapture={() => go(0)}
          >
            <label className="relative min-w-0 grow">
              <Search
                size={16}
                className="absolute top-3 left-3 text-slate-400"
              />
              <input
                type="search"
                className={field + " w-full pl-9"}
                placeholder="Member, ID or reference"
                aria-label="Search transactions"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select
              aria-label="Transaction type"
              className={field + " grow capitalize"}
              value={type}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All types</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {label(t)}
                </option>
              ))}
            </select>
            <select
              aria-label="Transaction status"
              className={field + " grow capitalize"}
              value={status}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">All statuses</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
        {!list.length ? (
          <div className="border-t p-10 text-center text-sm text-slate-600">
            {entries.length ? (
              <>
                <p>No entries match your filters.</p>
                <Button
                  variant="link"
                  onClick={() => {
                    search("");
                    filter("");
                    choose("");
                    go(0);
                  }}
                >
                  Clear filters
                </Button>
              </>
            ) : (
              <p>
                Member activity will appear here after a wallet transaction.
                Operating deposits appear in the cooperative wallet.
              </p>
            )}
          </div>
        ) : (
          <ul className="divide-y border-t">
            {list.slice(page * pageSize, (page + 1) * pageSize).map((e) => (
              <li
                key={e.id}
                className="grid min-w-0 grid-cols-1 gap-2 px-5 py-4 text-sm [overflow-wrap:anywhere] sm:grid-cols-[1fr_1.3fr_1fr] sm:gap-4"
              >
                <div>
                  <p className="font-medium">
                    {e.name || "Member unavailable"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {e.code} · {day(e.date)}
                  </p>
                </div>
                <div>
                  <p className="flex items-center gap-1 capitalize">
                    {e.direction === "credit" ? (
                      <ArrowDownLeft size={16} className="text-emerald-600" />
                    ) : e.direction === "debit" ? (
                      <ArrowUpRight size={16} />
                    ) : null}
                    {label(e.type)}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    {e.ref || "No reference"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 sm:block sm:text-right">
                  <div className="font-semibold tabular-nums">
                    {e.direction === "credit"
                      ? "+"
                      : e.direction === "debit"
                        ? "−"
                        : ""}
                    {money(e.amount)}
                  </div>
                  <span
                    className={
                      "text-xs capitalize " +
                      (e.status === "completed"
                        ? "text-emerald-700"
                        : "text-amber-800")
                    }
                  >
                    {e.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {list.length > pageSize && (
          <div className="flex items-center justify-between border-t p-4 text-xs">
            <Button
              size="sm"
              variant="outline"
              disabled={!page}
              onClick={() => go(page - 1)}
            >
              Previous
            </Button>
            {page + 1} / {Math.ceil(list.length / pageSize)}
            <Button
              size="sm"
              variant="outline"
              disabled={(page + 1) * pageSize >= list.length}
              onClick={() => go(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
