import Link from "@/components/shared/navigation-link";
import { createAdminClient } from "@/lib/supabase/server";
import { memberWalletSnapshot } from "@/lib/cooperative-wallet-snapshot";
import { memberSavingsSnapshot } from "@/lib/member-savings-snapshot";
import { memberDate } from "@/lib/member-directory";
import { money } from "@/lib/reporting/records";
import {
  entries,
  type Action,
  money as operationMoney,
} from "@/lib/operations/model";
import { ChevronDown } from "lucide-react";

export const recordTabs = {
  loans: "Loans",
  wallet: "Wallet",
  goals: "Personal savings",
  programmes: "Programmes",
  contributions: "Contributions",
  withdrawals: "Personal withdrawals",
  releases: "Programme withdrawals",
  legacy: "Other contributions",
  schedules: "Savings schedules",
  operations: "Cooperative activity",
  services: "Services",
  guarantees: "Guarantees",
};
export type RecordTab = keyof typeof recordTabs;
export const size = 10;
type Row = Record<string, any>;
const format = (a: unknown) => (a == null ? "—" : money(Number(a)));
const label = (v?: string) => v?.replaceAll("_", " ") || "—";
function List({
  items,
  empty = "No records in this section.",
}: {
  items: {
    title: string;
    date?: string;
    status?: string;
    amount?: string;
    detail?: string;
    ref?: string;
  }[];
  empty?: string;
}) {
  return items.length ? (
    <ul className="divide-y">
      {items.map((r, i) => (
        <li
          key={i}
          className="flex flex-wrap items-start justify-between gap-2 py-4 text-sm"
        >
          <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
            <span className="font-semibold first-letter:uppercase">
              {r.title}
            </span>
            {r.date && (
              <p className="text-xs text-slate-500">{memberDate(r.date)}</p>
            )}
            {r.detail && (
              <p className="text-xs leading-5 text-slate-600">{r.detail}</p>
            )}
            {r.ref && <p className="text-xs text-slate-500">{r.ref}</p>}
          </div>
          <div className="space-y-1 text-right">
            {r.amount && <p className="font-medium tabular-nums">{r.amount}</p>}
            {r.status && (
              <p className="text-xs capitalize text-slate-600">
                {label(r.status)}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p className="py-4 text-sm text-slate-600">{empty}</p>
  );
}
export function RecordPager({
  page,
  more,
  href,
}: {
  page: number;
  more: boolean;
  href: (page: number) => string;
}) {
  if (!page && !more) return null;
  return (
    <div className="mt-4 flex items-center justify-between gap-3 border-t pt-4 text-sm text-blue-700">
      {page > 0 ? (
        <Link prefetch={false} href={href(page - 1)}>
          Previous
        </Link>
      ) : (
        <span />
      )}
      <span className="text-slate-600">Page {page + 1}</span>
      {more ? (
        <Link prefetch={false} href={href(page + 1)}>
          Next
        </Link>
      ) : (
        <span />
      )}
    </div>
  );
}
export async function LoanCards({
  loans,
  org,
  id,
}: {
  loans: Row[];
  org: string;
  id: string;
}) {
  if (!loans.length)
    return (
      <p className="py-5 text-sm text-slate-600">
        No loan applications on this page.
      </p>
    );
  const db = createAdminClient(),
    ids = loans.map((l) => l.id);
  // Each loan page can contain more instalments and events than the REST row cap.
  async function related(
    table: string,
    fields: string,
    order: string,
    member = false,
    ascending = false,
  ) {
    const items: Row[] = [];
    for (;;) {
      let q = db
        .from(table)
        .select(fields, { count: "exact" })
        .eq("organization_id", org)
        .in("loan_id", ids);
      if (member) q = q.eq("member_id", id);
      const { data, error, count } = await q
        .order(order, { ascending })
        .order("id")
        .range(items.length, items.length + 499);
      if (error || !data || count === null) return { data: null, error: true };
      items.push(...data);
      if (items.length >= count) return { data: items, error: false };
      if (!data.length) return { data: null, error: true };
    }
  }
  const [dues, guarantors, cases, events, types, repayments] =
    await Promise.all([
      related(
        "loan_repayment_schedules",
        "loan_id,installment_number,due_date,total_amount,amount_paid,balance,status,paid_date,payment_reference",
        "installment_number",
        true,
        true,
      ),
      related(
        "loan_guarantor_approvals",
        "loan_id,guarantor_name,approval_status",
        "created_at",
      ),
      db
        .from("loan_cases")
        .select(
          "loan_id,accepted_at,authorised_at,funded_at,consented_at,revoked_at",
        )
        .eq("organization_id", org)
        .eq("member_id", id)
        .in("loan_id", ids),
      related("loan_events", "loan_id,action,created_at", "created_at"),
      db
        .from("loan_types")
        .select("id,name")
        .eq("organization_id", org)
        .in(
          "id",
          loans
            .map((l) => l.loan_type_id)
            .filter(Boolean)
            .concat("00000000-0000-0000-0000-000000000000"),
        ),
      related(
        "repayments",
        "loan_id,amount,payment_date,payment_method,reference_number",
        "payment_date",
      ),
    ]);
  return (
    <div className="space-y-3 py-3">
      {loans.map((loan) => {
        const schedule =
          dues.data?.filter((row) => row.loan_id === loan.id) || [];
        const guarantees =
          guarantors.data?.filter((row) => row.loan_id === loan.id) || [];
        const history =
          events.data?.filter((row) => row.loan_id === loan.id) || [];
        const terms = cases.data?.find((row) => row.loan_id === loan.id);
        const next = schedule.find((s) => Number(s.balance) > 0);
        const issued =
          !!loan.disbursement_date ||
          !!terms?.funded_at ||
          ["active", "disbursed", "completed", "defaulted"].includes(
            loan.status,
          );
        return (
          <details
            key={loan.id}
            className="group rounded-xl border border-slate-200"
          >
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-4 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
              <div className="min-w-0 flex-1 basis-36">
                <p className="break-words font-semibold text-[#062363]">
                  {types.data?.find((x) => x.id === loan.loan_type_id)?.name ||
                    "Loan application"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {memberDate(loan.application_date || loan.created_at)} ·{" "}
                  {loan.duration_months} months
                </p>
              </div>
              <div>
                <p className="text-sm font-semibold">
                  {format(loan.loan_amount)}
                </p>
                <p className="text-xs capitalize text-slate-600">
                  {label(loan.status)}
                </p>
              </div>
              <span className="flex items-center gap-1 text-xs font-medium text-blue-700">
                Details
                <ChevronDown size={16} className="group-open:rotate-180" />
              </span>
            </summary>
            <div className="space-y-4 border-t p-4 text-sm">
              <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
                {[
                  ["Principal", format(loan.loan_amount)],
                  ["Total repayment", format(loan.total_amount)],
                  [
                    "Interest rate",
                    loan.interest_rate == null ? "—" : loan.interest_rate + "%",
                  ],
                  ["Paid", issued ? format(loan.amount_paid) : "Not disbursed"],
                  [
                    "Balance due",
                    issued ? format(loan.balance) : "Not disbursed",
                  ],
                  [
                    "Next due",
                    issued && next ? memberDate(next.due_date) : "—",
                  ],
                  [
                    "Approved",
                    loan.approval_date ? memberDate(loan.approval_date) : "—",
                  ],
                  [
                    "Disbursed",
                    loan.disbursement_date || terms?.funded_at
                      ? memberDate(loan.disbursement_date || terms?.funded_at)
                      : "—",
                  ],
                  [
                    "Deduction consent",
                    cases.error
                      ? "Unavailable"
                      : terms?.revoked_at
                        ? "Revoked"
                        : terms?.consented_at
                          ? memberDate(terms.consented_at)
                          : "Not recorded",
                  ],
                ].map(([key, value]) => (
                  <div key={key} className="min-w-0 [overflow-wrap:anywhere]">
                    <dt className="text-xs text-slate-500">{key}</dt>
                    <dd className="mt-1 font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              {loan.purpose && <p className="break-words">{loan.purpose}</p>}
              {loan.status === "rejected" && loan.rejection_reason && (
                <p className="break-words text-red-800">
                  {loan.rejection_reason}
                </p>
              )}
              <h4 className="font-semibold">Repayment schedule</h4>
              {dues.error ? (
                <p role="alert">Schedule unavailable.</p>
              ) : (
                <List
                  empty="No instalments recorded."
                  items={schedule.map((r) => ({
                    title: "Instalment " + r.installment_number,
                    date: r.due_date,
                    amount: format(r.total_amount),
                    status: r.status,
                    detail:
                      "Paid " +
                      format(r.amount_paid) +
                      " · Remaining " +
                      format(r.balance) +
                      (r.paid_date
                        ? " · Paid on " + memberDate(r.paid_date)
                        : ""),
                    ref: r.payment_reference,
                  }))}
                />
              )}
              <h4 className="font-semibold">Repayment history</h4>
              {repayments.error ? (
                <p role="alert">Repayments unavailable.</p>
              ) : (
                <List
                  empty="No repayments recorded."
                  items={(repayments.data || [])
                    .filter((r) => r.loan_id === loan.id)
                    .map((r) => ({
                      title: label(r.payment_method) || "Repayment",
                      date: r.payment_date,
                      amount: format(r.amount),
                      ref: r.reference_number,
                    }))}
                />
              )}
              <h4 className="font-semibold">Guarantors</h4>
              {guarantors.error ? (
                <p role="alert">Guarantor records unavailable.</p>
              ) : (
                <List
                  empty="No guarantors recorded."
                  items={guarantees.map((r) => ({
                    title: r.guarantor_name || "Guarantor",
                    status: r.approval_status,
                  }))}
                />
              )}
              <h4 className="font-semibold">Loan activity</h4>
              {events.error ? (
                <p role="alert">Activity unavailable.</p>
              ) : (
                <List
                  items={history.map((r) => ({
                    title: label(r.action),
                    date: r.created_at,
                  }))}
                />
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}
export async function RecordList({
  org,
  id,
  tab,
  page,
  href,
}: {
  org: string;
  id: string;
  tab: Exclude<RecordTab, "loans">;
  page: number;
  href: (page: number) => string;
}) {
  try {
    const db = createAdminClient(),
      offset = page * size;
    const { mode, wallet } = await memberWalletSnapshot(org, id);
    const base = (table: string, cols: string, key = "member_id") =>
      db.from(table).select(cols).eq("organization_id", org).eq(key, id);
    const sorted = (table: string, cols: string) =>
      base(table, cols)
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + size);
    const scoped = (table: string, cols: string) =>
      sorted(table, cols).eq("financial_mode", mode);
    const rows = (r: { data: unknown; error: unknown }): Row[] => {
      if (r.error || !Array.isArray(r.data)) throw Error();
      return r.data;
    };
    let items: Parameters<typeof List>[0]["items"] = [],
      more = false,
      help = "";
    switch (tab) {
      case "goals": {
        const result = await memberSavingsSnapshot(org, id, "", offset, size);
        if (result.mode !== mode) throw Error();
        items = result.plans.map((p) => ({
          title: p.plan_name,
          date: p.created_at,
          amount: format(p.current_amount),
          status: p.status,
          detail:
            "Goal " +
            format(p.target_amount) +
            (p.withdrawal_date
              ? " · Target date " + memberDate(p.withdrawal_date)
              : ""),
        }));
        more = result.hasMore;
        break;
      }
      case "wallet": {
        let list: Row[] = [];
        if (mode === "live") {
          if (wallet.id)
            list = rows(
              await sorted(
                "transactions",
                "id,created_at,transaction_type,status,amount,balance_after,reference_number,payment_method,direction:metadata->>direction",
              ).eq("wallet_id", wallet.id),
            );
        } else {
          const parts = await Promise.all(
            [
              "test_wallet_entries",
              "test_wallet_operations",
              "test_savings_movements",
              "test_program_movements",
            ].map(async (table) => {
              const source =
                table === "test_wallet_entries"
                  ? "amount,provider_fee,reference,created_at"
                  : table === "test_wallet_operations"
                    ? "amount,kind,reference,status,created_at"
                    : table === "test_savings_movements"
                      ? "id,amount,action,created_at"
                      : "reference,amount,action,created_at";
              let q = base(table, source)
                .order("created_at", { ascending: false })
                .order(table === "test_program_movements" ? "reference" : "id")
                .range(offset, offset + size);

              if (table === "test_wallet_operations")
                q = q.eq("kind", "transfer");
              return rows(await q).map((r): Row => ({
                ...r,
                transaction_type:
                  r.kind ||
                  (r.action
                    ? (table === "test_savings_movements"
                        ? "Personal savings "
                        : "Programme ") + r.action
                    : "Deposit"),
                reference_number: r.reference || r.id,
                amount: Number(r.amount) - Number(r.provider_fee || 0),
                direction: r.action === "deposit" ? "debit" : "credit",
                status: r.status || "completed",
              }));
            }),
          );
          more = parts.some((p) => p.length > size);
          list = parts
            .flatMap((p) => p.slice(0, size))
            .sort(
              (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
            );
          help =
            "Simulated entries are grouped into pages of up to ten per transaction source.";
        }
        items = list.map((r) => ({
          title: label(r.transaction_type),
          date: r.created_at,
          ref: r.reference_number,
          amount: format(r.amount),
          status: r.status,
          detail: [
            r.direction,
            r.payment_method,
            r.balance_after != null
              ? "Balance " + format(r.balance_after)
              : null,
          ]
            .filter(Boolean)
            .join(" · "),
        }));
        break;
      }
      case "programmes":
        items = rows(
          await scoped(
            "member_program_enrollments",
            "id,enrolled_amount,enrollment_status,enrollment_date,created_at,savings_programs(program_name)",
          ).eq("savings_programs.organization_id", org),
        ).map((r) => ({
          title: r.savings_programs?.program_name || "Savings programme",
          date: r.enrollment_date,
          status: r.enrollment_status,
          amount: format(r.enrolled_amount),
        }));
        break;
      case "contributions":
        items = rows(
          await scoped(
            "savings_contributions",
            "id,created_at,amount,contribution_type,status,transaction_reference,savings_programs(program_name)",
          ).eq("savings_programs.organization_id", org),
        ).map((r) => ({
          title: r.savings_programs?.program_name || label(r.contribution_type),
          date: r.created_at,
          amount: format(r.amount),
          status: r.status,
          ref: r.transaction_reference,
        }));
        help =
          "Programme contributions. Dues, shares and payroll receipts appear in Cooperative activity.";
        break;
      case "legacy":
        if (mode === "live")
          items = rows(
            await sorted(
              "contributions",
              "id,created_at,contribution_type,amount,contribution_date,reference_number,payment_method",
            ),
          ).map((r) => ({
            title: label(r.contribution_type),
            amount: format(r.amount),
            date: r.contribution_date || r.created_at,
            ref: r.reference_number,
            detail: label(r.payment_method),
          }));
        help = "Historic contribution records appear only in live mode.";
        break;
      case "releases":
        items = rows(
          await sorted(
            "savings_withdrawal_requests",
            "id,created_at,requested_amount,status,transaction_reference,member_program_enrollments!inner(financial_mode,organization_id,member_id),savings_programs(program_name)",
          )
            .eq("savings_programs.organization_id", org)
            .eq("member_program_enrollments.financial_mode", mode)
            .eq("member_program_enrollments.organization_id", org)
            .eq("member_program_enrollments.member_id", id),
        ).map((r) => ({
          title: r.savings_programs?.program_name || "Programme release",
          amount: format(r.requested_amount),
          date: r.created_at,
          ref: r.transaction_reference,
          status: r.status,
        }));
        break;
      case "withdrawals":
        items = rows(
          await scoped(
            "withdrawal_requests",
            "id,created_at,amount,status,release_destination",
          ),
        ).map((r) => ({
          title: "Personal savings release",
          amount: format(r.amount),
          status: r.status,
          date: r.created_at,
          detail: label(r.release_destination),
        }));
        break;
      case "schedules":
        items = rows(
          await scoped(
            "savings_schedules",
            "id,created_at,amount,status,frequency,next_run_date,target_kind",
          ),
        ).map((r) => ({
          title: label(r.target_kind) + " · " + r.frequency,
          amount: format(r.amount),
          date: r.created_at,
          status: r.status,
          detail: r.next_run_date
            ? "Next run " + memberDate(r.next_run_date)
            : "",
        }));
        break;
      case "operations":
        items = rows(
          await base("coop_operations", "seq,created_at,amount,kind,reference")
            .eq("financial_mode", mode)
            .not("kind", "in", "(vote,attend)")
            .order("seq", { ascending: false })
            .range(offset, offset + size),
        ).map((r) => ({
          title: entries[r.kind as Action] || label(r.kind),
          date: r.created_at,
          ref: r.reference,
          amount: r.amount ? operationMoney(r.amount) : "",
        }));
        break;
      case "services":
        items = rows(
          await sorted(
            "service_applications",
            "created_at,status,requested_amount,cooperative_services(service_name)",
          ).eq("cooperative_services.organization_id", org),
        ).map((r) => ({
          title: r.cooperative_services?.service_name || "Service request",
          amount: r.requested_amount == null ? "" : format(r.requested_amount),
          status: r.status,
          date: r.created_at,
        }));
        break;
      case "guarantees":
        items = rows(
          await base(
            "loan_guarantor_approvals",
            "id,created_at,approval_status,approved_at,declined_at",
            "guarantor_member_id",
          )
            .order("created_at", { ascending: false })
            .order("id")
            .range(offset, offset + size),
        ).map((r) => ({
          title: "Guarantee request",
          status: r.approval_status,
          date: r.created_at,
          detail: r.approved_at
            ? "Approved " + memberDate(r.approved_at)
            : r.declined_at
              ? "Declined " + memberDate(r.declined_at)
              : "",
        }));
        break;
    }
    return (
      <>
        {mode === "test" && !["services", "guarantees"].includes(tab) && (
          <p className="text-sm text-amber-800">
            Test wallet · Simulated activity
          </p>
        )}
        {help && <p className="text-xs leading-5 text-slate-600">{help}</p>}
        <List
          items={
            tab === "wallet" && mode === "test" ? items : items.slice(0, size)
          }
        />
        <RecordPager
          page={page}
          more={
            more ||
            (!(tab === "wallet" && mode === "test") && items.length > size)
          }
          href={href}
        />
      </>
    );
  } catch {
    return (
      <p role="alert" className="py-4 text-sm">
        Records unavailable. Refresh to try again.
      </p>
    );
  }
}
