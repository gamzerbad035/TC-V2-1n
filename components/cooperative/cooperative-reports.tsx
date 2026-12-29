"use client";
import { useState } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  ArrowUpRight,
  Printer,
  Users,
  Landmark,
  ArrowDownLeft,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "@/components/shared/navigation-link";
import { ExportButton } from "./export-button";
import { money, type Period, type summary } from "@/lib/reporting/records";

const colors = [
  "#0055e7",
  "#00a68c",
  "#f5ad38",
  "#798fb1",
  "#773ed6",
  "#e46465",
];
const compact = new Intl.NumberFormat("en-NG", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const panel =
  "min-w-0 rounded-[20px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
const field =
  "h-10 min-w-0 rounded-xl border bg-white px-3 text-sm text-slate-800";
function formatDate(key: string) {
  const d = new Date(key);
  return key.length === 4
    ? key
    : d.toLocaleDateString("en-GB", {
        timeZone: "UTC",
        month: "short",
        ...(key.length === 7 ? { year: "2-digit" } : { day: "numeric" }),
      });
}
type Data = ReturnType<typeof summary>;
export function CooperativeReports({
  data,
  period,
  name,
  today,
}: {
  data: Data;
  period: Period;
  name: string;
  today: string;
}) {
  const [chart, setChart] = useState("Payments"),
    [view, setView] = useState("Members"),
    [type, choose] = useState("summary");
  const { stats, trend } = data;
  const finance = chart === "Payments";
  const segments =
    view === "Loans"
      ? data.loanStatus
      : view === "Members"
        ? data.memberStatus
        : data.entryStatus;
  const count = segments.reduce((n, d) => n + d.value, 0);
  const keys = finance
    ? (["deposits", "repayments"] as const)
    : (["registrations"] as const);
  const empty = finance
    ? !stats.deposits && !stats.repayments
    : !stats.registrations;
  return (
    <article className="space-y-5 text-slate-900" data-report="">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">Reports</h1>
          <p className="mt-1 text-sm text-slate-500 [overflow-wrap:anywhere]">
            {name} · {period.from || "Beginning"} – {period.to || today} · WAT
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 print:hidden">
          <select
            aria-label="Export dataset"
            className={field}
            value={type}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="summary">Summary</option>
            <option value="members">Member directory</option>
            <option value="loans">Loan records</option>
            <option value="member-transactions">Member transactions</option>
            <option value="transactions">All wallet entries</option>
            <option value="report">Full report</option>
          </select>
          <ExportButton type={type} period={period} mode={data.mode} />
          <ExportButton type={type} period={period} mode={data.mode} excel title="Excel" />
          <Button
            type="button"
            variant="outline"
            aria-label="Print report or save as PDF"
            title="Print or save as PDF"
            onClick={() => window.print()}
          >
            <Printer size={17} />
          </Button>
        </div>
      </header>
      {data.mode === "test" && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Test mode · Wallet figures are simulated. Member registrations and
          loan records belong to the cooperative.
        </p>
      )}
      <form
        method="get"
        className="flex flex-wrap items-end gap-3 print:hidden"
      >
        {(["from", "to"] as const).map((k) => (
          <label
            key={k}
            className="grid min-w-0 gap-1 text-xs font-medium capitalize text-slate-600"
          >
            {k}
            <input
              name={k}
              type="date"
              className={field}
              defaultValue={period[k]}
              max={today}
              min="1900-01-01"
            />
          </label>
        ))}
        <Button
          className="h-10 rounded-xl bg-[#062363] text-white"
          type="submit"
        >
          Apply dates
        </Button>
        <Link
          href="/auth/cooperative/reports"
          className="p-2 text-sm font-medium text-blue-700"
        >
          All time
        </Link>
        <p className="w-full text-xs leading-5 text-slate-500">
          Filter by registration date, loan creation date and wallet entry date.
          Downloads use the applied dates.
        </p>
      </form>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Member deposits",
            v: money(stats.deposits),
            note: "Completed credits after fees",
            icon: ArrowDownLeft,
          },
          {
            label: "Loan repayments",
            v: money(stats.repayments),
            note: "From member wallets",
            icon: Wallet,
          },
          {
            label: "Registrations",
            v: stats.registrations,
            note: stats.active + " currently active",
            icon: Users,
          },
          {
            label: "Outstanding now",
            v: money(stats.outstanding),
            note: stats.open + " open loans created in period",
            icon: Landmark,
          },
        ].map(({ label, v, note, icon: Icon }, i) => (
          <div
            key={label}
            className={
              "min-w-0 rounded-[20px] border p-5 " +
              (i ? "bg-white" : "bg-[#062363] text-white")
            }
          >
            <dt className="flex items-center justify-between gap-2 text-sm">
              {label}
              <Icon
                size={17}
                className={i ? "text-blue-600" : "text-blue-200"}
              />
            </dt>
            <dd className="my-2 text-2xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]">
              {v}
            </dd>
            <dd
              className={"text-xs " + (i ? "text-slate-500" : "text-blue-100")}
            >
              {note}
            </dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(285px,1fr)]">
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-[#062363]">Member activity</h2>
            <div className="flex rounded-xl bg-slate-100 p-1 print:hidden">
              {["Payments", "Registrations"].map((v) => (
                <button
                  key={v}
                  aria-pressed={chart === v}
                  onClick={() => setChart(v)}
                  className={
                    "rounded-lg px-3 py-2 text-xs font-medium " +
                    (chart === v
                      ? "bg-white text-blue-700 shadow-sm"
                      : "text-slate-600")
                  }
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-4">
            {keys.map((k, i) => (
              <span
                key={k}
                className="flex items-center gap-2 text-xs capitalize text-slate-600"
              >
                <span
                  className="size-2.5 rounded-sm"
                  style={{ background: colors[i] }}
                />
                {k}
                {finance ? " (NGN)" : ""}
              </span>
            ))}
          </div>
          <div className="mt-5 h-64 min-w-0">
            {empty ? (
              <div className="grid h-full place-items-center rounded-xl bg-slate-50 px-4 text-center text-sm text-slate-500">
                {finance
                  ? "No completed member deposits or loan repayments in this period."
                  : "No registrations in this period."}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={trend}
                  accessibilityLayer
                  margin={{ top: 10, right: 8, bottom: 0, left: -6 }}
                  barCategoryGap="25%"
                >
                  <CartesianGrid
                    strokeDasharray="4 5"
                    stroke="#dfe7f4"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatDate}
                    tick={{ fill: "#65738c", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={18}
                    tickMargin={10}
                  />
                  <YAxis
                    width={60}
                    allowDecimals={finance}
                    tickFormatter={(v) => compact.format(v)}
                    tick={{ fill: "#65738c", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "#f4f8ff" }}
                    formatter={(v) => (finance ? money(Number(v)) : Number(v))}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #e1e9f7",
                      fontSize: 12,
                    }}
                  />
                  {keys.map((k, i) => (
                    <Bar
                      key={k}
                      name={k[0].toUpperCase() + k.slice(1)}
                      dataKey={k}
                      maxBarSize={46}
                      fill={colors[i]}
                      radius={[5, 5, 0, 0]}
                      isAnimationActive={false}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-[#062363]">{view} by status</h2>
            <select
              aria-label="Status breakdown"
              className={field + " print:hidden"}
              value={view}
              onChange={(e) => setView(e.target.value)}
            >
              {["Members", "Loans", "Transactions"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          {count ? (
            <>
              <div className="relative mx-auto mt-4 h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={segments}
                      nameKey="name"
                      dataKey="value"
                      innerRadius="72%"
                      outerRadius="96%"
                      stroke="white"
                      isAnimationActive={false}
                    >
                      {segments.map((s, i) => (
                        <Cell key={s.name} fill={colors[i % colors.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
                  <strong className="text-3xl font-semibold">{count}</strong>
                  <span className="text-xs text-slate-500">Total</span>
                </div>
              </div>
              <ul className="mt-4 space-y-2">
                {segments.map((s, i) => (
                  <li
                    key={s.name}
                    className="flex items-center gap-2 text-sm capitalize"
                  >
                    <span
                      className="size-2.5 rounded-full"
                      style={{ background: colors[i % colors.length] }}
                    />
                    {s.name}
                    <span className="ml-auto text-slate-500">
                      {Math.round((100 * s.value) / count)}%
                    </span>
                    <strong>{s.value}</strong>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="my-12 text-center text-sm text-slate-500">
              No {view.toLowerCase()} in this period.
            </p>
          )}
        </section>
      </div>
      <details className={panel}>
        <summary className="cursor-pointer font-semibold text-[#062363]">
          Figures behind the chart
        </summary>
        <div className="mt-4 max-h-80 overflow-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead>
              <tr>
                {["Period", "Registrations", "Deposits", "Loan repayments"].map(
                  (h) => (
                    <th className="p-2 first:text-left" key={h}>
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {trend.map((r) => (
                <tr key={r.date} className="border-t">
                  <td className="p-2 text-left">{r.date}</td>
                  <td className="p-2">{r.registrations}</td>
                  <td className="p-2">{money(r.deposits)}</td>
                  <td className="p-2">{money(r.repayments)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <nav
        aria-label="Related records"
        className="flex flex-wrap gap-4 text-sm text-blue-700 print:hidden"
      >
        {[
          ["Members", "members"],
          ["Loan applications", "applications"],
          ["Member transactions", "deposits"],
          ["Activity history", "audit-logs"],
        ].map(([t, path]) => (
          <Link
            key={path}
            className="flex items-center gap-1"
            href={"/auth/cooperative/" + path}
          >
            {t}
            <ArrowUpRight size={15} />
          </Link>
        ))}
      </nav>
    </article>
  );
}
