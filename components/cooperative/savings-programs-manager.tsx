"use client";
import { useState } from "react";
import useSWR from "swr";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Search,
  Target,
  CalendarClock,
  Coins,
  Users,
  ChartNoAxesCombined,
  Wallet,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import Link from "@/components/shared/navigation-link";
import { SavingsProgramDetail } from "./savings-program-detail";
import {
  formats,
  intervals,
  programmeStatus,
  programmeInput,
  programmeDate,
  releaseText,
} from "@/lib/programme-terms";
import { memberMoney as money } from "@/lib/member-dashboard";

const api = "/api/cooperative/savings-programs";
type Row = Record<string, any>;
const methods = [
  ["flexible", "Let members choose when to save.", Coins],
  ["fixed", "Hold savings for a period or until a date.", CalendarClock],
  ["target", "Track progress towards a shared goal.", Target],
  ["thrift", "Encourage regular contributions.", Users],
  [
    "investment",
    "Collect funds under your own investment terms.",
    ChartNoAxesCombined,
  ],
] as const;
const initial = {
  program_name: "",
  description: "",
  program_type: "flexible",
  minimum_contribution: "",
  maximum_contribution: "",
  total_contributions_target: "",
  max_participants: "",
  lock_in_period_days: "",
  maturity_date: "",
  enrollment_start_date: "",
  enrollment_end_date: "",
  auto_deduct_enabled: false,
  contribution_frequency: "flexible",
  interest_calculation_method: "none",
  interest_rate: "",
  interest_period: "monthly",
  enrollment_open: true,
};
const steps = ["Programme", "Contributions", "Access & release", "Review"];
const classInput =
  "mt-2 block h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-950 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-100";
async function call(url: string, options?: RequestInit) {
  const r = await fetch(url, { ...options, cache: "no-store" });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Could not complete this request.");
  return d;
}
function Summary({ p }: { p: Row }) {
  return (
    <div className="min-w-0 space-y-4 rounded-2xl border border-teal-900/10 bg-teal-50/50 p-5 text-sm">
      <div className="text-xs font-semibold uppercase tracking-wider text-teal-800">
        Member preview
      </div>
      <h3 className="break-words text-xl font-semibold">
        {p.program_name || "Your savings programme"}
      </h3>
      {p.description && (
        <p className="whitespace-pre-line break-words leading-relaxed text-slate-600">
          {p.description}
        </p>
      )}
      <dl className="divide-y divide-teal-900/10">
        {[
          [
            "Each contribution",
            p.minimum_contribution
              ? money(+p.minimum_contribution) +
                (p.maximum_contribution
                  ? " – " + money(+p.maximum_contribution)
                  : " minimum")
              : "Set a minimum",
          ],
          [
            "Frequency",
            intervals[p.contribution_frequency as keyof typeof intervals],
          ],
          [
            "Group target",
            p.total_contributions_target
              ? money(+p.total_contributions_target)
              : "None",
          ],
          [
            "Automatic savings",
            p.auto_deduct_enabled ? "Member opt-in" : "Off",
          ],
          ["Withdrawals", releaseText(p)],
          [
            "Enrolment",
            !p.enrollment_open
              ? "Closed"
              : p.enrollment_start_date || p.enrollment_end_date
                ? (p.enrollment_start_date || "Now") +
                  " – " +
                  (p.enrollment_end_date || "Ongoing")
                : "Open on publication",
          ],
          ["Capacity", p.max_participants || "Unlimited"],
          ...(p.interest_rate > 0
            ? [
                [
                  "Stated interest",
                  p.interest_rate +
                    "% " +
                    p.interest_calculation_method +
                    " · " +
                    p.interest_period,
                ],
              ]
            : []),
        ].map(([k, v]) => (
          <div key={k} className="flex flex-wrap justify-between gap-2 py-3">
            <dt className="text-slate-600">{k}</dt>
            <dd className="ml-auto text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs leading-relaxed text-slate-600">
        The first contribution comes from your wallet. Approved withdrawals
        return to the same wallet.
      </p>
    </div>
  );
}
export function SavingsProgramsManager({
  organizationId,
}: {
  organizationId: string;
}) {
  const { data, error, mutate } = useSWR<Row[]>(
    api + "?org_id=" + organizationId,
    call,
  );
  const [q, search] = useState(""),
    [filter, choose] = useState("All"),
    [id, view] = useState(""),
    [edit, setEdit] = useState<Row | null>(null),
    [p, set] = useState<Row>(initial),
    [step, go] = useState(0),
    [busy, wait] = useState(false),
    [issue, warn] = useState(""),
    [action, ask] = useState<{ row: Row; label: string } | null>(null);
  const rows = data || [],
    shown = rows.filter(
      (r) =>
        (filter === "All" || programmeStatus(r) === filter) &&
        r.program_name.toLowerCase().includes(q.toLowerCase().trim()),
    );
  function start(row?: Row) {
    const values: Row = { ...initial };
    if (row)
      for (const k of Object.keys(initial))
        values[k] = k.endsWith("_date")
          ? programmeDate(row[k])
          : (row[k] ?? values[k]);
    if (row && !row.is_active) values.enrollment_open = true;
    set(values);
    setEdit(row || {});
    go(0);
    warn("");
  }
  function move(n: number) {
    go(n);
    warn("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function patch(next: Row) {
    set({ ...p, ...next });
    warn("");
  }
  function input(name: string, label: string, kind = "money", hint = "") {
    const date = kind === "date",
      txt = kind === "text";
    return (
      <label className="block min-w-0 text-sm font-medium">
        {label}
        <input
          type={date ? "date" : "text"}
          inputMode={
            txt || date ? undefined : kind === "number" ? "numeric" : "decimal"
          }
          className={classInput}
          value={p[name]}
          onChange={(e) => patch({ [name]: e.target.value })}
          maxLength={txt ? 100 : 18}
          placeholder={hint}
        />
      </label>
    );
  }
  function check(n: number) {
    const v = { ...p, is_active: true };
    if (n === 0 && !p.program_name.trim())
      throw Error("Give this programme a name.");
    if (n === 1)
      programmeInput({
        ...v,
        program_type: p.program_type === "fixed" ? "flexible" : p.program_type,
        enrollment_open: false,
        maturity_date: null,
        enrollment_start_date: null,
        enrollment_end_date: null,
      });
    if (n >= 2) programmeInput(v);
  }
  async function save(draft: boolean) {
    if (busy) return;
    try {
      wait(true);
      warn("");
      const values = {
        ...p,
        organization_id: organizationId,
        draft,
        is_active: !draft,
      };
      programmeInput(values);
      await call(api + (edit?.id ? "/" + edit.id : ""), {
        method: edit?.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      setEdit(null);
      choose("All");
      search("");
      mutate();
      toast.success(
        draft
          ? "Draft saved"
          : edit?.id
            ? "Programme updated"
            : "Programme published",
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Please retry.");
    } finally {
      wait(false);
    }
  }
  async function confirm() {
    if (!action || busy) return;
    wait(true);
    try {
      const { row, label } = action;
      await call(
        api + "/" + row.id,
        label === "Pause"
          ? { method: "DELETE" }
          : {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                is_active: true,
                enrollment_open: label !== "Close enrolment",
                draft: false,
              }),
            },
      );
      ask(null);
      mutate();
      toast.success("Programme updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Please retry.");
    } finally {
      wait(false);
    }
  }
  if (id)
    return (
      <SavingsProgramDetail
        programId={id}
        onBack={() => {
          view("");
          mutate();
        }}
      />
    );
  if (edit)
    return (
      <section data-savings-flow="" className="space-y-6 text-slate-900">
        <button
          className="flex items-center gap-2 text-sm text-teal-800"
          disabled={busy}
          onClick={() => setEdit(null)}
        >
          <ArrowLeft size={16} />
          Back to programmes
        </button>
        <h1 className="text-2xl font-semibold tracking-tight">
          {edit.id ? "Edit savings programme" : "Create savings programme"}
        </h1>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s}>
              <button
                className="flex w-full items-center gap-2 border-b-2 py-3 text-left text-xs font-semibold text-slate-500 aria-[current=step]:border-teal-700 aria-[current=step]:text-teal-900 sm:text-sm"
                aria-current={step === i ? "step" : undefined}
                disabled={i >= step || busy}
                onClick={() => move(i)}
              >
                <span
                  className={
                    "grid size-7 shrink-0 place-items-center rounded-full " +
                    (i <= step ? "bg-teal-900 text-white" : "bg-slate-200")
                  }
                >
                  {i < step ? <Check size={15} /> : i + 1}
                </span>
                {s}
              </button>
            </li>
          ))}
        </ol>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
          <form
            className="min-w-0 space-y-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-7"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                check(step);
                if (step === 3) save(false);
                else move(step + 1);
              } catch (e) {
                warn((e as Error).message);
              }
            }}
          >
            {step === 0 && (
              <>
                <h2 className="text-lg font-semibold">
                  How will members save?
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {methods.map(([k, h, Icon]) => (
                    <button
                      type="button"
                      key={k}
                      aria-pressed={p.program_type === k}
                      className="rounded-xl border p-4 text-left hover:border-teal-700 aria-pressed:border-teal-800 aria-pressed:bg-teal-50 aria-pressed:ring-1 aria-pressed:ring-teal-800"
                      onClick={() =>
                        patch({
                          program_type: k,
                          contribution_frequency:
                            k === "thrift" ? "monthly" : "flexible",
                        })
                      }
                    >
                      <Icon size={20} className="mb-3 text-teal-800" />
                      <span className="block text-sm font-semibold">
                        {formats[k]}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-slate-600">
                        {h}
                      </span>
                    </button>
                  ))}
                </div>
                {input(
                  "program_name",
                  "Programme name",
                  "text",
                  "e.g. Back-to-school savings",
                )}
                <label className="block text-sm font-medium">
                  Description (optional)
                  <textarea
                    className={classInput + " min-h-24 py-3"}
                    value={p.description}
                    maxLength={800}
                    placeholder="What should members know before joining?"
                    onChange={(e) => patch({ description: e.target.value })}
                  />
                </label>
              </>
            )}
            {step === 1 && (
              <>
                <h2 className="text-lg font-semibold">
                  Set the contribution rules
                </h2>
                <p className="text-sm text-slate-600">
                  These amounts apply to each payment, including the first
                  deposit.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {input(
                    "minimum_contribution",
                    "Minimum (₦)",
                    "money",
                    "e.g. 1000",
                  )}
                  {input(
                    "maximum_contribution",
                    "Maximum (₦)",
                    "money",
                    "No limit",
                  )}
                </div>
                {input(
                  "total_contributions_target",
                  "Group target (₦)" +
                    (p.program_type === "target" ? "" : " · optional"),
                  "money",
                  "Total across all members",
                )}
                <p className="text-xs text-slate-600">
                  The group target tracks contributions. Reaching it does not
                  stop deposits.
                </p>
                <label className="block text-sm font-medium">
                  Suggested frequency
                  <select
                    className={classInput}
                    value={p.contribution_frequency}
                    onChange={(e) =>
                      patch({
                        contribution_frequency: e.target.value,
                        auto_deduct_enabled: false,
                      })
                    }
                  >
                    {Object.entries(intervals).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={p.auto_deduct_enabled}
                    disabled={["one-time", "quarterly"].includes(
                      p.contribution_frequency,
                    )}
                    onChange={(e) =>
                      patch({ auto_deduct_enabled: e.target.checked })
                    }
                  />
                  <span>
                    Allow automatic wallet contributions
                    <small className="mt-1 block text-slate-600">
                      Each member must authorise a daily, weekly or monthly
                      schedule.
                    </small>
                  </span>
                </label>
                <details
                  open={!!edit.interest_rate}
                  className="space-y-3 text-sm"
                >
                  <summary className="cursor-pointer font-medium">
                    Interest terms (optional)
                  </summary>
                  <p className="text-slate-600">
                    These terms are for disclosure. The cooperative handles
                    interest calculations and payments separately.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label>
                      Method
                      <select
                        value={p.interest_calculation_method}
                        className={classInput}
                        onChange={(e) =>
                          patch({
                            interest_calculation_method: e.target.value,
                            interest_rate: "",
                          })
                        }
                      >
                        {["none", "simple", "compound"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    {p.interest_calculation_method !== "none" && (
                      <>
                        {input("interest_rate", "Rate (%)")}
                        <label>
                          Period
                          <select
                            className={classInput}
                            value={p.interest_period}
                            onChange={(e) =>
                              patch({ interest_period: e.target.value })
                            }
                          >
                            {["daily", "monthly", "quarterly", "annually"].map(
                              (v) => (
                                <option key={v}>{v}</option>
                              ),
                            )}
                          </select>
                        </label>
                      </>
                    )}
                  </div>
                </details>
              </>
            )}
            {step === 2 && (
              <>
                <h2 className="text-lg font-semibold">
                  When can members join?
                </h2>
                <p className="text-sm text-slate-600">
                  Leave the dates empty for ongoing enrolment. Dates use West
                  Africa Time.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {input("enrollment_start_date", "Opens", "date")}
                  {input("enrollment_end_date", "Closes", "date")}
                </div>
                {input(
                  "max_participants",
                  "Member limit",
                  "number",
                  "Unlimited",
                )}
                <h2 className="border-t pt-5 text-lg font-semibold">
                  When can members withdraw?
                </h2>
                <p className="text-sm text-slate-600">
                  Set a holding period, maturity date or both. Members can
                  request a release after both conditions are met. Deposits stop
                  after maturity.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {input(
                    "lock_in_period_days",
                    "Days from joining",
                    "number",
                    "0",
                  )}
                  {input("maturity_date", "Maturity date", "date")}
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <h2 className="text-lg font-semibold">
                  Review before publishing
                </h2>
                <p className="text-sm leading-6 text-slate-600">
                  Members can join with a wallet contribution. Each withdrawal
                  needs cooperative approval. Financial terms are protected once
                  members join.
                </p>
                <Summary p={p} />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={p.enrollment_open}
                    onChange={(e) =>
                      patch({ enrollment_open: e.target.checked })
                    }
                  />
                  Accept new members during the enrolment window
                </label>
              </>
            )}
            {issue && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800"
              >
                {issue}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t pt-5">
              {step > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="mr-auto"
                  disabled={busy}
                  onClick={() => move(step - 1)}
                >
                  Previous
                </Button>
              )}
              {step === 3 && (!edit.id || edit.metadata?.draft) && (
                <Button
                  variant="outline"
                  type="button"
                  disabled={busy}
                  onClick={() => save(true)}
                >
                  Save draft
                </Button>
              )}
              <Button
                disabled={busy}
                type="submit"
                className="bg-teal-900 text-white hover:bg-teal-800"
              >
                {step < 3
                  ? "Continue"
                  : edit.is_active
                    ? "Save changes"
                    : "Publish programme"}
                <ArrowRight size={16} />
              </Button>
            </div>
          </form>
          {step !== 3 ? (
            <aside className="hidden lg:block">
              <Summary p={p} />
            </aside>
          ) : (
            <aside className="rounded-xl border bg-white p-5 text-sm leading-relaxed text-slate-600">
              Published programmes appear in Member savings. Drafts remain
              private. Close enrolment to prevent new members joining while
              existing members continue saving.
            </aside>
          )}
        </div>
      </section>
    );
  return (
    <section data-savings-flow="" className="space-y-6 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-teal-800">
            Cooperative savings
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Savings programmes
          </h1>
        </div>
        <Button
          className="bg-teal-900 text-white hover:bg-teal-800"
          onClick={() => start()}
        >
          <Plus size={17} />
          Create programme
        </Button>
      </header>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-teal-800">
        {[
          ["Member savings", "member-savings"],
          ["Programme requests", "savings-requests"],
          ["Personal withdrawals", "withdrawal-requests"],
        ].map(([name, path]) => (
          <Link
            key={path}
            href={"/auth/cooperative/" + path}
            className="flex items-center gap-1"
          >
            {name}
            <ChevronRight size={14} />
          </Link>
        ))}
      </div>
      {!data || error ? (
        <div className="rounded-xl border bg-white p-8">
          {error ? (
            <button onClick={() => mutate()}>
              Programmes unavailable · Retry
            </button>
          ) : (
            "Loading savings programmes…"
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              [
                "Open programmes",
                rows.filter((p) => programmeStatus(p) === "Open").length,
              ],
              [
                "Active enrolments",
                rows.reduce((s, p) => s + Number(p.current_participants), 0),
              ],
              [
                "Total contributions",
                money(
                  rows.reduce(
                    (s, p) => s + Number(p.total_contributions_actual),
                    0,
                  ),
                ),
              ],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border bg-white p-5">
                <p className="text-sm text-slate-600">{k}</p>
                <p className="mt-2 break-words text-xl font-semibold">{v}</p>
              </div>
            ))}
          </div>
          {!!rows.length && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border bg-white px-3">
                <Search size={17} />
                <input
                  className="min-w-0 flex-1 text-sm outline-none"
                  aria-label="Search programmes"
                  placeholder="Search programmes"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <select
                className="h-11 rounded-lg border bg-white px-3 text-sm"
                aria-label="Filter programmes"
                value={filter}
                onChange={(e) => choose(e.target.value)}
              >
                {[
                  "All",
                  "Draft",
                  "Scheduled",
                  "Open",
                  "Full",
                  "Closed",
                  "Paused",
                  "Matured",
                ].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}
          {shown.length === 0 && (
            <div className="rounded-2xl border bg-white p-9 text-center">
              <Wallet className="mx-auto mb-4 text-teal-800" />
              <h2 className="font-semibold">
                {rows.length
                  ? "No matching programmes"
                  : "Create your first savings programme"}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
                {rows.length
                  ? "Change your search or filter."
                  : "Set a minimum contribution and withdrawal terms. Members choose how much to save from their wallets."}
              </p>
            </div>
          )}
          {shown.map((r) => (
            <article
              key={r.id}
              className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="min-w-0 break-words text-lg font-semibold">
                  {r.program_name}
                </h2>
                <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900">
                  {programmeStatus(r)}
                </span>
              </div>
              <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                {[
                  [
                    "Per deposit",
                    money(+r.minimum_contribution) +
                      (r.maximum_contribution
                        ? " – " + money(+r.maximum_contribution)
                        : "+"),
                  ],
                  [
                    "Enrolments",
                    r.current_participants +
                      (r.max_participants ? " / " + r.max_participants : ""),
                  ],
                  ["Contributions", money(+r.total_contributions_actual)],
                  ["Withdrawal eligibility", releaseText(r)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <span className="block text-xs text-slate-500">{k}</span>
                    <span className="mt-1 block font-medium">{v}</span>
                  </div>
                ))}
              </div>
              {r.total_contributions_target > 0 && (
                <div>
                  <p className="mb-1 text-xs text-slate-600">
                    Group target · {money(+r.total_contributions_target)}
                  </p>
                  <progress
                    className="h-2 w-full accent-teal-800"
                    aria-label="Target progress"
                    max={r.total_contributions_target}
                    value={r.total_contributions_actual}
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-2 border-t pt-4">
                <Button variant="outline" onClick={() => start(r)}>
                  Edit
                </Button>
                {!r.metadata?.draft && (
                  <>
                    <Button variant="outline" onClick={() => view(r.id)}>
                      Activity
                    </Button>
                    {r.is_active && (
                      <Button
                        variant="outline"
                        onClick={() =>
                          ask({
                            row: r,
                            label: r.enrollment_open
                              ? "Close enrolment"
                              : "Reopen enrolment",
                          })
                        }
                      >
                        {r.enrollment_open
                          ? "Close enrolment"
                          : "Reopen enrolment"}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      onClick={() =>
                        ask({ row: r, label: r.is_active ? "Pause" : "Resume" })
                      }
                    >
                      {r.is_active ? "Pause" : "Resume"}
                    </Button>
                  </>
                )}
              </div>
            </article>
          ))}
        </>
      )}
      <Dialog open={!!action} onOpenChange={(v) => !v && ask(null)}>
        <DialogContent>
          <DialogTitle>
            {action?.label} · {action?.row.program_name}?
          </DialogTitle>
          <DialogDescription>
            {action?.label === "Pause"
              ? "New deposits and enrolments will stop. Members retain their balances and can request eligible withdrawals."
              : action?.label === "Close enrolment"
                ? "Existing members can continue saving. New members cannot join."
                : "Members will be able to join within the programme dates and capacity."}
          </DialogDescription>
          <Button disabled={busy} onClick={confirm}>
            Confirm
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
