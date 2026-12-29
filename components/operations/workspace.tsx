"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChartPie,
  Coins,
  Download,
  HandHeart,
  Landmark,
  LayoutGrid,
  RefreshCw,
  ScrollText,
  Wallet,
} from "lucide-react";
import { ActionDialog, control, plain, primary, type Task } from "./actions";
import {
  money,
  dateLabel,
  accounts,
  names,
  type Action,
  advancedOperation,
  type Snapshot,
  type Role,
  type Item,
  type Account,
} from "@/lib/operations/model";

const areas = [
  ["overview", "Overview", LayoutGrid],
  ["shares", "Share capital", Landmark],
  ["dues", "Contributions", Coins],
  ["payroll", "Payroll", ScrollText],
  ["welfare", "Welfare", HandHeart],
  ["agm", "AGM", CalendarDays],
  ["dividends", "Dividends", ChartPie],
  ["accounts", "Accounts", BookOpen],
] as const;
type Area = (typeof areas)[number][0];
const box = "min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const hint = "text-[13px] leading-relaxed text-slate-600";
const heading = "text-lg font-semibold tracking-tight text-slate-950";
const split = "flex flex-wrap items-center justify-between gap-3";
function Block({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className={box + " space-y-4"}>
      <header className={split}>
        <div className="max-w-2xl">
          <h2 className={heading}>{title}</h2>
          {description && <p className={hint + " mt-1"}>{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </section>
  );
}
function Table({
  titles,
  rows,
  empty,
}: {
  titles: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  if (!rows.length)
    return (
      <p className="rounded-xl border border-dashed bg-slate-50 px-4 py-7 text-center text-sm text-slate-600">
        {empty}
      </p>
    );
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full text-left text-[13px] tabular-nums">
        <thead className="bg-slate-50 text-xs text-slate-600">
          <tr>
            {titles.map((title) => (
              <th
                key={title}
                className="whitespace-nowrap px-3 py-3 font-medium"
              >
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, i) => (
            <tr key={i} className="hover:bg-slate-50">
              {row.map((cell, n) => (
                <td
                  key={n}
                  className="max-w-xs px-3 py-3 [overflow-wrap:anywhere]"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function csv(filename: string, rows: (string | number)[][]) {
  const raw = rows
    .map((row) =>
      row
        .map((value) => {
          const clean = String(value)
            .replace(/[\r\n]+/g, " ")
            .replaceAll('"', '""');
          return '"' + (/^\s*[+=@-]/.test(clean) ? "'" : "") + clean + '"';
        })
        .join(","),
    )
    .join("\r\n");
  const file = URL.createObjectURL(
    new Blob(["\uFEFF" + raw], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = file;
  a.download = filename + ".csv";
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(file), 1000);
}
function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800">
      {children}
    </span>
  );
}
function Metrics({ items }: { items: [string, string][] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(([label, value], idx) => (
        <div
          key={label}
          className={
            "min-w-0 rounded-xl border p-4 " +
            (idx
              ? "border-slate-200 bg-white"
              : "border-blue-700 bg-blue-700 text-white")
          }
        >
          <p
            className={
              "text-xs font-medium " +
              (idx ? "text-slate-500" : "text-blue-100")
            }
          >
            {label}
          </p>
          <p className="mt-2 break-words text-lg font-semibold tracking-tight tabular-nums sm:text-xl">
            {value}
          </p>
        </div>
      ))}
    </div>
  );
}
const sum = (rows: { amount: number }[]) =>
  rows.reduce((n, i) => n + i.amount, 0);
const totalDue = (rows: { balance: number }[]) =>
  rows.reduce((n, i) => n + i.balance, 0);
const monthLabel = (month: string) =>
  new Date(month + "-01T12:00:00Z").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  });
function areaFromUrl(): Area {
  const param = new URLSearchParams(window.location.search).get("section");
  return areas.find(([k]) => k === param)?.[0] ?? "overview";
}
export function Operations({ role }: { role: Role }) {
  const owner = role === "owner",
    endpoint = owner ? "/api/cooperative/operations" : "/api/member/operations";
  const [data, setData] = useState<Snapshot | null>(null),
    [tab, select] = useState<Area>("overview"),
    [task, begin] = useState<Task | null>(null),
    [search, find] = useState(""),
    [month, period] = useState(""),
    [flash, notify] = useState(""),
    [error, fail] = useState(""),
    [loading, wait] = useState(true);
  const serial = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++serial.current;
    wait(true);
    fail("");
    try {
      const r = await fetch(endpoint, { cache: "no-store" });
      const result = await r.json();
      if (!r.ok || result.role !== role)
        throw Error(result.error || "The register could not be loaded.");
      if (id === serial.current) setData(result);
      return result as Snapshot;
    } catch (err) {
      if (id === serial.current) {
        setData(null);
        fail(
          err instanceof Error
            ? err.message
            : "Unable to refresh. Check your connection.",
        );
      }
    } finally {
      if (id === serial.current) wait(false);
    }
  }, [endpoint, role]);
  useEffect(() => {
    const active = () => {
      select(areaFromUrl());
      find("");
      period("");
    };
    active();
    void refresh();
    window.addEventListener("popstate", active);
    return () => {
      serial.current++;
      window.removeEventListener("popstate", active);
    };
  }, [refresh]);
  function show(area: Area) {
    select(area);
    find("");
    if (!["dues", "payroll"].includes(area)) period("");
    notify("");
    const url = new URL(window.location.href);
    url.searchParams.set("section", area);
    window.history.replaceState(window.history.state, "", url);
  }
  const title = owner ? "Cooperative operations" : "My cooperative";
  if (!data)
    return (
      <main className="mx-auto max-w-6xl space-y-4 p-6">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {error ? (
          <div className={box}>
            <p role="alert">{error}</p>
            <button onClick={() => void refresh()} className={plain + " mt-4"}>
              Try again
            </button>
          </div>
        ) : (
          <div role="status" className="rounded-xl bg-white p-8 text-sm">
            Loading records…
          </div>
        )}
      </main>
    );
  const { people, shares, dues, claims, meetings, history, balances: b } = data;
  const peopleById = new Map(people.map((p) => [p.id, p]));
  function who(id: string) {
    const person = peopleById.get(id);
    return person ? person.name + " · " + person.code : "Member unavailable";
  }
  const active = people.filter((p) => p.active).length;
  const buttons = (
    kind: Action,
    options: Omit<Task, "kind"> = {},
    main = false,
    label = names[kind],
  ) => (
    <button
      className={main ? primary : plain}
      disabled={loading || (data.advanced === false && advancedOperation(kind))}
      onClick={() => begin({ kind, ...options })}
    >
      {label}
    </button>
  );
  const matches = (id: string, extra = "") =>
    (who(id) + " " + extra).toLowerCase().includes(search.trim().toLowerCase());
  const searchBox = (
    <input
      className={control + " sm:max-w-xs"}
      type="search"
      aria-label="Find a member"
      placeholder="Member name or ID"
      value={search}
      onChange={(e) => find(e.target.value)}
    />
  );
  const months = [...new Set(dues.map((r) => r.month))].sort().reverse();
  const current = month && months.includes(month) ? month : months[0];
  const selected = dues.filter((r) => r.month === current);
  const approved = selected.filter((r) => r.authorised);
  const paidWelfare = claims.filter((c) => c.status === "Paid");
  const pending = claims.filter((c) => c.status === "Pending");
  const payable = meetings
    .filter((m) => m.phase === "Passed")
    .flatMap((m) => m.allocations)
    .filter((a) => !a.paid);
  const open = meetings.filter((m) => m.phase === "Open");
  const selectedPeople = selected.filter((q) => !owner || matches(q.member));
  const label = (key: Area, name: string) =>
    key === "accounts" && !owner ? "My statement" : name;
  const info: Record<Area, string> = {
    overview: "",
    shares: shares.length
      ? shares.reduce((n, s) => n + s.units, 0).toLocaleString() + " paid units"
      : "No shares recorded",
    dues: current
      ? money(totalDue(selected)) + " outstanding · " + monthLabel(current)
      : "No contribution month open",
    payroll: approved.length + " authorised · " + money(totalDue(approved)),
    welfare: pending.length + " pending · " + paidWelfare.length + " paid",
    agm:
      open.length +
      " open · " +
      meetings.filter((m) => m.phase === "Scheduled").length +
      " scheduled",
    dividends: money(sum(payable)) + " payable",
    accounts: owner
      ? "Journal and trial balance"
      : "Recorded payments and receipts",
  };
  async function exportPayroll() {
    const newest = await refresh();
    if (!newest || !data) return;
    if (newest.version !== data.version || newest.mode !== data.mode) {
      notify(
        "The register changed. Review current authorisations and export again.",
      );
      return;
    }
    const entries = newest.dues.filter(
      (d) => d.month === current && d.authorised && d.balance > 0,
    );
    if (!entries.length) return;
    const members = new Map(newest.people.map((p) => [p.id, p]));
    if (entries.some((r) => !members.get(r.member)?.active)) {
      notify(
        "An authorised member is no longer active. Review the roster before exporting.",
      );
      return;
    }
    csv(newest.mode + "-payroll-" + current, [
      [
        "Register",
        "Period",
        "Member ID",
        "Name",
        "Authorised NGN",
        "Cycle ID",
        "Register version",
      ],
      ...entries.map((r) => [
        newest.mode,
        r.month,
        members.get(r.member)!.code,
        members.get(r.member)!.name,
        (r.balance / 100).toFixed(2),
        r.id,
        newest.version,
      ]),
    ]);
  }
  const timeline = (items: Item[]) => (
    <Table
      titles={[
        "Recorded",
        "Entry",
        ...(owner ? ["Member"] : []),
        "Reference",
        "Amount",
      ]}
      empty="No activity recorded yet."
      rows={items.map((i) => [
        dateLabel(i.date),
        <span key={i.id}>
          {i.label}
          <small className="block text-slate-500">{i.note}</small>
        </span>,
        ...(owner ? [i.member ? who(i.member) : "—"] : []),
        i.ref || "—",
        i.amount ? money(i.amount) : "—",
      ])}
    />
  );
  const exportButton = (caption: string, handle: () => void) => (
    <button className={plain} onClick={handle} disabled={loading}>
      <Download size={15} />
      {caption}
    </button>
  );
  const cycleSelector = current ? (
    <select
      aria-label="Contribution period"
      className={control + " sm:max-w-48"}
      value={current}
      onChange={(e) => period(e.target.value)}
    >
      {months.map((m) => (
        <option key={m} value={m}>
          {monthLabel(m)}
        </option>
      ))}
    </select>
  ) : null;
  const proposals = meetings.filter((m) => m.distribution > 0);
  const journal = history.filter((i) => i.debit && i.credit);
  const reversed = new Set(
    journal.filter((i) => i.kind === "reverse").map((i) => i.parent),
  );
  const keys = Object.keys(accounts) as Account[];
  const dr = (n: number) => Math.max(0, n),
    cr = (n: number) => Math.max(0, -n);
  const totals = b
    ? keys.reduce((a, k) => [a[0] + dr(b[k]), a[1] + cr(b[k])], [0, 0])
    : [0, 0];
  const amountText = (n: number) => (n / 100).toFixed(2);
  const accountLabel = (k: Account | undefined) => (k ? accounts[k] : "");
  const personal = (i: Item) =>
    ["settle", "dividend"].includes(i.kind) ? "Received" : "Paid";
  function exportEntries() {
    csv(data!.mode + (owner ? "-journal" : "-statement"), [
      [
        "Entry",
        "Recorded UTC",
        "Description",
        ...(owner ? ["Member", "Debit", "Credit"] : ["Direction"]),
        "Amount NGN",
        "Reference",
        "Details",
        "Related entry ID",
        "Entry ID",
      ],
      ...journal.map((i) => [
        i.seq,
        i.date,
        i.label,
        ...(owner
          ? [
              i.member ? who(i.member) : "",
              accountLabel(i.debit),
              accountLabel(i.credit),
            ]
          : [personal(i)]),
        amountText(i.amount),
        i.ref,
        i.note,
        i.parent,
        i.id,
      ]),
    ]);
  }
  return (
    <main className="mx-auto min-w-0 max-w-7xl space-y-5 px-4 py-6 pb-28 text-slate-900 sm:px-7">
      <header className={split}>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {title}
          </h1>
          <p className={hint + " mt-1"}>
            {owner
              ? "Member capital, contributions, financial records and decisions."
              : "Your shareholding, contributions, support requests and meetings."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge>
            {data.mode === "test" ? "Test register" : "Live register"}
          </Badge>
          <button
            className={plain}
            onClick={() => void refresh()}
            disabled={loading}
          >
            <RefreshCw className={loading ? "animate-spin" : ""} size={15} />
            Refresh
          </button>
        </div>
      </header>
      <nav
        aria-label="Operations"
        className="flex flex-wrap gap-1 border-b border-slate-200 pb-3"
      >
        {areas.map(([key, name, Icon]) => (
          <button
            key={key}
            aria-pressed={key === tab}
            className={
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium " +
              (tab === key
                ? "bg-blue-700 text-white"
                : "text-slate-600 hover:bg-blue-50")
            }
            onClick={() => show(key)}
          >
            <Icon size={15} />
            {label(key, name)}
          </button>
        ))}
      </nav>
      {data.advanced === false &&
        ["payroll", "welfare", "agm", "dividends"].includes(tab) && (
          <p className={box + " text-sm"}>
            Starting new activity here requires Standard or Premium. You can
            still review prior records and revoke existing authorisations.
          </p>
        )}
      {flash && (
        <p
          role="status"
          className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900"
        >
          {flash}
        </p>
      )}
      {tab === "overview" && (
        <>
          <Metrics
            items={[
              ["Paid share capital", money(sum(shares))],
              ["Contributions due", money(totalDue(dues))],
              ["Dividends payable", money(sum(payable))],
              owner
                ? ["Welfare available", money(data.available)]
                : ["Meetings open", String(open.length)],
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {areas.slice(1).map(([key, name, Icon]) => (
              <button
                className={
                  box +
                  " group text-left transition-colors hover:border-blue-400"
                }
                key={key}
                onClick={() => show(key)}
              >
                <div className={split}>
                  <span className="inline-flex items-center gap-3 font-semibold">
                    <span className="rounded-lg bg-blue-50 p-2 text-blue-700">
                      <Icon size={19} />
                    </span>
                    {label(key, name)}
                  </span>
                  <ArrowUpRight
                    size={17}
                    className="text-slate-400 group-hover:text-blue-700"
                  />
                </div>
                <p className={"mt-3 " + hint}>{info[key]}</p>
              </button>
            ))}
          </div>
          <Block
            title="Recent activity"
            description={
              owner
                ? "Record only verified external payments. This register stays separate from the savings, loan and wallet ledgers."
                : "No automatic debit runs here. Check your statement for payments recorded by the cooperative."
            }
          >
            {timeline(history.slice(0, 6))}
          </Block>
        </>
      )}
      {tab === "shares" && (
        <>
          <Metrics
            items={[
              ["Paid capital", money(sum(shares))],
              ["Price per share", data.unit ? money(data.unit) : "Unset"],
              ["Units held", String(shares.reduce((n, r) => n + r.units, 0))],
              [
                owner ? "Shareholders" : "Receipts",
                String(
                  owner
                    ? shares.length
                    : history.filter((h) => h.kind === "issue").length,
                ),
              ],
            ]}
          />
          <Block
            title={owner ? "Share register" : "My shares"}
            description="Each receipt records fully paid units. The shareholding at the time of a dividend proposal determines the allocation."
            actions={
              owner &&
              (data.unit
                ? buttons(
                    "issue",
                    { context: "Each share · " + money(data.unit) },
                    true,
                  )
                : buttons("price", {}, true))
            }
          >
            {!!data.legacy && (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                {data.legacy} historical share contribution records exist
                outside this register. Reconcile them before entering holdings
                or proposing dividends.
              </p>
            )}
            {owner && searchBox}
            <Table
              titles={["Shareholder", "Units", "Paid capital"]}
              rows={shares
                .filter((r) => matches(r.member))
                .map((r) => [who(r.member), r.units, money(r.amount)])}
              empty={
                data.unit
                  ? "No matching paid holdings."
                  : "The cooperative has not set its share price yet."
              }
            />
          </Block>
          <Block title="Share receipts">
            {timeline(
              history.filter((r) => r.kind === "issue" && matches(r.member)),
            )}
          </Block>
        </>
      )}
      {(tab === "dues" || tab === "payroll") && (
        <>
          <Block
            title={
              tab === "dues"
                ? "Compulsory contributions"
                : "Payroll authorisations"
            }
            description={
              tab === "dues"
                ? owner
                  ? "Set one amount for all active members for a month. Record direct payments after verification. Use Payroll to match employer remittances."
                  : "Choose a month to see what you owe and what you have paid. To pay through your employer, open Payroll and authorise that month’s outstanding amount."
                : owner
                  ? "Export all current authorisations for the selected month. Replace any earlier file with the latest one before processing. Match each employer remittance once."
                  : "Authorise the outstanding amount for one month. Revoke before payroll is processed. No money is deducted here."
            }
            actions={
              owner &&
              (tab === "dues"
                ? buttons(
                    "cycle",
                    { context: active + " active members" },
                    true,
                  )
                : approved.length > 0 &&
                  exportButton(
                    "Export authorised CSV",
                    () => void exportPayroll(),
                  ))
            }
          >
            <div className={split}>
              {cycleSelector}
              {owner && searchBox}
            </div>
            {current && (
              <Metrics
                items={[
                  ["Expected", money(sum(selected))],
                  [
                    owner ? "Received" : "Paid",
                    money(sum(selected) - totalDue(selected)),
                  ],
                  ["Outstanding", money(totalDue(selected))],
                  ["Payroll authorised", money(totalDue(approved))],
                ]}
              />
            )}
            <div className="divide-y divide-slate-100">
              {selectedPeople.map((r) => {
                const context =
                  who(r.member) +
                  " · " +
                  monthLabel(r.month) +
                  " · Outstanding " +
                  money(r.balance);
                const opts = { parent: r.id, member: r.member, context };
                return (
                  <div key={r.member} className={split + " py-3 text-sm"}>
                    <div>
                      <p className="font-medium">{who(r.member)}</p>
                      <p className={hint}>
                        {money(r.amount - r.balance)}{" "}
                        {owner ? "received" : "paid"} of {money(r.amount)}
                        {r.payroll > 0 && " · Payroll " + money(r.payroll)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>
                        {r.balance === 0
                          ? "Paid"
                          : r.authorised
                            ? "Payroll authorised"
                            : money(r.balance) + " due"}
                      </Badge>
                      {r.balance > 0 &&
                        (tab === "dues" ? (
                          r.authorised || !owner ? (
                            <button
                              className={plain}
                              onClick={() => show("payroll")}
                            >
                              Payroll
                            </button>
                          ) : (
                            buttons("receipt", {
                              ...opts,
                              value: (r.balance / 100).toFixed(2),
                            })
                          )
                        ) : owner ? (
                          r.authorised &&
                          buttons("payroll", {
                            ...opts,
                            value: (r.balance / 100).toFixed(2),
                          })
                        ) : (
                          buttons(r.authorised ? "revoke" : "consent", opts)
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {!selectedPeople.length && (
              <p className={hint}>
                {current
                  ? "No matching members."
                  : owner
                    ? "Open a contribution month under Contributions to begin."
                    : "Your cooperative has not assigned you a monthly contribution yet."}
              </p>
            )}
          </Block>
          <Block title="Contribution records">
            {timeline(
              history.filter(
                (h) =>
                  (tab === "dues"
                    ? ["receipt", "payroll"]
                    : ["consent", "revoke", "payroll"]
                  ).includes(h.kind) &&
                  h.note === current &&
                  matches(h.member),
              ),
            )}
          </Block>
        </>
      )}
      {tab === "welfare" && (
        <>
          <Block
            title="Welfare fund"
            description={
              owner
                ? "Approve support against unreserved funds. Record the payment separately after disbursement."
                : "Track requests and decisions. Only the cooperative owner and you can see your request here."
            }
            actions={
              owner ? buttons("gift", {}, true) : buttons("claim", {}, true)
            }
          >
            {b && (
              <Metrics
                items={[
                  ["Available", money(data.available)],
                  [
                    "Reserved",
                    money(sum(claims.filter((c) => c.status === "Approved"))),
                  ],
                  ["Awaiting review", String(pending.length)],
                  ["Paid", money(sum(paidWelfare))],
                ]}
              />
            )}
            {owner && searchBox}
            <div className="space-y-3">
              {claims
                .filter((c) => matches(c.member))
                .map((c) => {
                  const opts = {
                    parent: c.id,
                    context:
                      who(c.member) +
                      " · " +
                      money(c.amount) +
                      " · " +
                      c.reason,
                  };
                  return (
                    <article
                      key={c.id}
                      className="space-y-2 rounded-xl border p-4 text-sm"
                    >
                      <div className={split}>
                        <p className="font-semibold">
                          {who(c.member)} · {money(c.amount)}
                        </p>
                        <Badge>{c.status}</Badge>
                      </div>
                      <p className="break-words">{c.reason}</p>
                      <p className={hint + " break-words"}>
                        {dateLabel(c.date)}
                        {c.decision && " · " + c.decision}
                      </p>
                      {owner && (
                        <div className="flex flex-wrap gap-2">
                          {c.status === "Pending" ? (
                            <>
                              {buttons("accept", opts)}
                              {buttons("decline", opts)}
                            </>
                          ) : (
                            c.status === "Approved" && buttons("settle", opts)
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
            </div>
            {!claims.length && (
              <p className={hint}>No requests submitted yet.</p>
            )}
          </Block>
          <Block title="Fund activity">
            {timeline(
              history.filter(
                (r) => ["gift", "settle"].includes(r.kind) && matches(r.member),
              ),
            )}
          </Block>
        </>
      )}
      {tab === "agm" && (
        <>
          <Block
            title="Annual general meetings"
            description="Each meeting has one resolution. Members check in before voting. Quorum counts attendance. The approval percentage uses Yes and No votes only."
            actions={
              owner &&
              buttons(
                "meeting",
                { context: active + " eligible members" },
                true,
              )
            }
          >
            {!meetings.length && (
              <p className={hint}>No meetings scheduled yet.</p>
            )}
            {meetings.map((m) => {
              const opts = {
                parent: m.id,
                context:
                  m.title +
                  " · " +
                  m.attended +
                  " present · " +
                  m.cast +
                  " votes",
              };
              const concluded = ["Passed", "Failed", "No quorum"].includes(
                m.phase,
              );
              return (
                <article
                  className="space-y-4 rounded-xl border p-4 text-sm [overflow-wrap:anywhere]"
                  key={m.id}
                >
                  <div className={split}>
                    <div>
                      <h3 className="text-base font-semibold">{m.title}</h3>
                      <p className={hint}>
                        {dateLabel(m.date)} ·{" "}
                        {new Date(m.date).toLocaleTimeString("en-GB", {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Africa/Lagos",
                        })}{" "}
                        WAT · {m.venue}
                      </p>
                    </div>
                    <Badge>{m.phase}</Badge>
                  </div>
                  <p className="whitespace-pre-wrap">{m.agenda}</p>
                  {m.distribution > 0 && (
                    <div className="space-y-1 rounded-lg bg-blue-50 p-3 text-blue-950">
                      <p className="font-semibold">
                        Proposed dividend · {money(m.distribution)}
                      </p>
                      <p className="whitespace-pre-wrap">{m.basis}</p>
                      {!owner && (
                        <p>Your allocation · {money(sum(m.allocations))}</p>
                      )}
                      <button
                        className="font-medium underline"
                        onClick={() => show("dividends")}
                      >
                        View allocation
                      </button>
                    </div>
                  )}
                  <p className={hint}>
                    {m.eligible} eligible · {m.attended} present · Quorum{" "}
                    {m.quorum} · {m.cast} votes · {m.threshold}% approval
                    required
                  </p>
                  {m.phase==="Open" && <section className="space-y-2 rounded-xl border bg-slate-50 p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
                      <span>{m.attended>=m.quorum?"Quorum reached":(m.quorum-m.attended)+" more needed for quorum"}</span>
                      <span>{m.attended} of {m.eligible} checked in</span>
                    </div>
                    <progress aria-label="Attendance towards quorum" className="w-full accent-blue-700" value={Math.min(m.attended,m.quorum)} max={m.quorum}/>
                    <p>{owner?"Close voting and record the minutes when voting is complete. Closing below quorum records no quorum.":m.myVote?"Your vote is recorded and cannot be changed.":m.checked?"Choose Yes, No or Abstain. You can vote only once.":"Check in first, then cast your vote."}</p>
                    <p className="text-slate-600">Results appear after closing. Abstentions count towards attendance and are excluded from the approval percentage.</p>
                  </section>}
                  {concluded && (
                    <p className="font-medium">
                      Yes {m.yes} · No {m.no} · Abstain {m.abstain}
                    </p>
                  )}
                  {m.minutes && (
                    <details>
                      <summary className="cursor-pointer font-medium">
                        {m.phase === "Cancelled"
                          ? "Reason for cancellation"
                          : "Meeting minutes"}
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap">{m.minutes}</p>
                    </details>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    {owner && m.phase === "Scheduled" && (
                      <>
                        {!m.distribution &&
                          buttons("proposal", {
                            parent: m.id,
                            context:
                              m.title +
                              " · Unallocated surplus " +
                              money(data.surplus),
                          })}
                        {Date.parse(m.date) <= Date.now() ? (
                          buttons("open", opts, true)
                        ) : (
                          <span className={hint}>
                            Refresh at the scheduled start to open voting.
                          </span>
                        )}
                        {buttons("cancel", opts)}
                      </>
                    )}
                    {m.phase === "Open" &&
                      (owner
                        ? buttons("close", opts, true)
                        : !m.checked
                          ? buttons("attend", opts, true)
                          : !m.myVote &&
                            buttons(
                              "vote",
                              {
                                parent: m.id,
                                context:
                                  m.title +
                                  " · " +
                                  m.agenda +
                                  (m.distribution
                                    ? " · " +
                                      money(m.distribution) +
                                      " · " +
                                      m.basis
                                    : ""),
                              },
                              true,
                            ))}
                    {!owner && m.checked && (
                      <Badge>
                        {m.myVote ? "Your vote · " + m.myVote : "Checked in"}
                      </Badge>
                    )}
                  </div>
                </article>
              );
            })}
          </Block>
        </>
      )}
      {tab === "dividends" && (
        <>
          <Block
            title="Dividends and surplus"
            description={
              owner
                ? "Use recorded surplus after allowing for reserves. Attach one proposal to a scheduled AGM. Closing a successful vote creates a liability. Record each payment only after settlement."
                : "Your allocation is based on paid units at the time of the proposal. A passed resolution makes the allocation payable. No transfer runs automatically."
            }
            actions={
              <button className={plain} onClick={() => show("agm")}>
                View meetings
              </button>
            }
          >
            <Metrics
              items={[
                ...(b
                  ? [
                      ["Unallocated surplus", money(data.surplus)] as [
                        string,
                        string,
                      ],
                    ]
                  : []),
                [
                  "Awaiting vote",
                  money(
                    sum(
                      proposals
                        .filter((m) => ["Scheduled", "Open"].includes(m.phase))
                        .flatMap((m) => m.allocations),
                    ),
                  ),
                ],
                ["Payable", money(sum(payable))],
                [
                  "Paid",
                  money(
                    sum(
                      proposals
                        .flatMap((m) => m.allocations)
                        .filter((a) => a.paid),
                    ),
                  ),
                ],
              ]}
            />
            {owner &&
              meetings
                .filter((m) => m.phase === "Scheduled" && !m.distribution)
                .map((m) => (
                  <div key={m.id} className={split}>
                    <span className="text-sm font-semibold">{m.title}</span>
                    {buttons(
                      "proposal",
                      {
                        parent: m.id,
                        context:
                          m.title +
                          " · Unallocated surplus " +
                          money(data.surplus),
                      },
                      true,
                    )}
                  </div>
                ))}
            {!proposals.length && (
              <p className={hint}>No dividend proposed yet.</p>
            )}
            {proposals.map((m) => (
              <article
                key={m.id}
                className="space-y-3 rounded-xl border p-4 text-sm [overflow-wrap:anywhere]"
              >
                <div className={split}>
                  <h3 className="font-semibold">
                    {m.title} · {money(m.distribution)}
                  </h3>
                  <Badge>{m.phase}</Badge>
                </div>
                <p className={hint}>{m.basis}</p>
                <Table
                  titles={[
                    "Shareholder",
                    "Allocation",
                    "Status",
                    ...(owner ? ["Action"] : []),
                  ]}
                  empty="No allocation for you in this proposal."
                  rows={m.allocations.map((a) => [
                    who(a.member),
                    money(a.amount),
                    a.paid
                      ? "Paid"
                      : m.phase === "Passed"
                        ? "Payable"
                        : ["Scheduled", "Open"].includes(m.phase)
                          ? "Proposed"
                          : "Not approved",
                    ...(owner
                      ? [
                          m.phase === "Passed" && !a.paid
                            ? buttons("dividend", {
                                member: a.member,
                                parent: m.id,
                                context:
                                  m.title +
                                  " · " +
                                  who(a.member) +
                                  " · " +
                                  money(a.amount),
                              })
                            : "—",
                        ]
                      : []),
                  ])}
                />
              </article>
            ))}
          </Block>
          <Block title="Payment history">
            {timeline(history.filter((i) => i.kind === "dividend"))}
          </Block>
        </>
      )}
      {tab === "accounts" && (
        <>
          {b && (
            <>
              <Block
                title="Financial accounts"
                description="This book covers entries made in Cooperative operations only. It excludes existing savings, loans and wallet balances. Record verified external transactions once."
                actions={
                  <>
                    {buttons("expense")}
                    {buttons("income", {}, true)}
                  </>
                }
              >
                <Metrics
                  items={[
                    ["External bank", money(b.bank)],
                    ["Income", money(-b.income)],
                    ["Expenses", money(b.expense)],
                    ["Operating result", money(-b.income - b.expense)],
                  ]}
                />
              </Block>
              <Block
                title="Trial balance"
                description="Cumulative totals for the current register."
                actions={exportButton("Trial balance CSV", () =>
                  csv(data.mode + "-trial-balance", [
                    ["Account", "Debit NGN", "Credit NGN"],
                    ...keys.map((k) => [
                      accounts[k],
                      amountText(dr(b[k])),
                      amountText(cr(b[k])),
                    ]),
                    ["Total", amountText(totals[0]), amountText(totals[1])],
                  ]),
                )}
              >
                <Table
                  titles={["Account", "Debit", "Credit"]}
                  rows={[
                    ...keys.map((k) => [
                      accounts[k],
                      b[k] > 0 ? money(b[k]) : "—",
                      b[k] < 0 ? money(-b[k]) : "—",
                    ]),
                    ["Total", money(totals[0]), money(totals[1])],
                  ]}
                  empty="No balances."
                />
              </Block>
            </>
          )}
          <Block
            title={owner ? "Journal" : "My statement"}
            description={
              owner
                ? "Reverse an incorrect income or expense entry to retain both records."
                : "Your verified external payments and receipts in My cooperative. Your savings and loan statements remain separate."
            }
            actions={
              journal.length > 0 &&
              exportButton(
                owner ? "Journal CSV" : "Statement CSV",
                exportEntries,
              )
            }
          >
            <Table
              titles={[
                "Recorded",
                "Description",
                ...(owner ? ["Debit", "Credit"] : ["Direction"]),
                "Amount",
                "Reference",
                ...(owner ? ["Correction"] : []),
              ]}
              empty="No payments or receipts recorded yet."
              rows={journal.map((i) => [
                dateLabel(i.date),
                <div key={i.id}>
                  <p className="font-medium">
                    #{i.seq} · {i.label}
                  </p>
                  <small>
                    {i.member && owner ? who(i.member) + " · " : ""}
                    {i.note}
                  </small>
                </div>,
                ...(owner
                  ? [accountLabel(i.debit), accountLabel(i.credit)]
                  : [personal(i)]),
                money(i.amount),
                i.ref || "—",
                ...(owner
                  ? [
                      reversed.has(i.id)
                        ? "Reversed"
                        : ["income", "expense"].includes(i.kind)
                          ? buttons("reverse", {
                              parent: i.id,
                              context:
                                "#" +
                                i.seq +
                                " · " +
                                i.note +
                                " · " +
                                i.ref +
                                " · " +
                                money(i.amount),
                            })
                          : "—",
                    ]
                  : []),
              ])}
            />
          </Block>
        </>
      )}
      {task && (
        <ActionDialog
          key={task.kind}
          task={task}
          data={data}
          endpoint={endpoint}
          who={who}
          close={() => begin(null)}
          done={(msg) => {
            begin(null);
            notify(msg);
            if (task.kind === "cycle") period("");
            void refresh();
          }}
        />
      )}
    </main>
  );
}
