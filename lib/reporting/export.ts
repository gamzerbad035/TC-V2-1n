import { workbook,excelType } from "./workbook";
import { staffOwner } from "@/lib/staff-owner";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { recordAdminEvent } from "@/lib/console/server";
import { getSubscriptionLimits } from "@/lib/utils/subscription-access";
import { loadRecords } from "./load";
import {
  day,
  period,
  filterRecords,
  summary,
  type Period,
  type Records,
} from "./records";

type Cell = string | number | null | undefined;
export function csv(rows: Cell[][]) {
  const cell = (v: Cell) => {
    if (typeof v === "number") return String(v);
    const s = String(v ?? "").replaceAll("\0", "");
    // Keep spreadsheet formulas and international phone numbers as text.
    const escaped = /^[\s\u0000-\u001f]*[=+@\-]|^[\r\n\t]|^0\d/.test(s)
      ? "'" + s
      : s;
    return '"' + escaped.replaceAll('"', '""') + '"';
  };
  return (
    "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n"
  );
}
const types = [
  "members",
  "loans",
  "transactions",
  "summary",
  "report",
  "member-transactions",
];
export function exportRows(source: Records, p: Period, type: string) {
  const { members, entries, loans, balances, mode } = filterRecords(source, p);
  const directory = new Map(source.members.map((m) => [m.id, m]));
  const rows: Cell[][] = [];
  if (type === "summary" || type === "report") {
    const report = summary(source, p);
    const s = report.stats;
    rows.push(
      ["Metric", "Value"],
      ["Wallet mode", mode],
      ["From (WAT)", p.from || "Beginning"],
      ["Through (WAT)", p.to || "Present"],
      ["Registrations", s.registrations],
      ["Active among registrations", s.active],
      ["Member deposits (NGN)", s.deposits],
      ["Loan repayments (NGN)", s.repayments],
      ["Open loans created in period", s.open],
      ["Outstanding now on these loans (NGN)", s.outstanding],
      ["Completed member wallet entries", s.completed],
      ["Pending member wallet entries", s.pending],
      ["Savings added (NGN)", report.savingsIn],
      ["Savings released (NGN)", report.savingsOut],
      ["Net savings movement (NGN)", (Math.round(report.savingsIn*100)-Math.round(report.savingsOut*100))/100],
      ["Loan applications", report.applications],
      [],
      ["Period (WAT)", "Deposits (NGN)", "Repayments (NGN)", "Savings added (NGN)", "Savings released (NGN)", "Registrations", "Cumulative registrations in range", "Loan applications"],
      ...report.trend.map(r => [r.date, r.deposits, r.repayments, r.saved, r.released, r.registrations, r.registrationsToDate, r.applications]),
      [],
      ["Current open loan status", "Loan count", "Outstanding now (NGN)"],
      ...report.exposure.map(r => [r.status, r.count, r.amount]),
      [],
      ["Weekday (WAT)", "Completed member entries"],
      ...report.weekdays.map(r => [r.name, r.count]),
    );
  }
  if (type === "members" || type === "report") {
    if (rows.length) rows.push([]);
    rows.push([
      "Member ID",
      "Full name",
      "Email",
      "Phone",
      "Status",
      "Registered (WAT)",
      "Current wallet (NGN)",
      "Wallet mode",
    ]);
    for (const m of members)
      rows.push([
        m.member_id,
        m.full_name,
        m.email,
        m.phone,
        m.status,
        day(m.created_at),
        balances.get(m.id) ?? 0,
        mode,
      ]);
  }
  if (type === "loans" || type === "report") {
    if (rows.length) rows.push([]);
    rows.push([
      "Loan ID",
      "Member ID",
      "Full name",
      "Created (WAT)",
      "Principal (NGN)",
      "Rate (%)",
      "Months",
      "Total due (NGN)",
      "Paid (NGN)",
      "Balance (NGN)",
      "Status",
    ]);
    for (const l of loans) {
      const m = directory.get(l.member_id);
      rows.push([
        l.id,
        m?.member_id,
        m?.full_name,
        day(l.created_at),
        l.loan_amount,
        l.interest_rate,
        l.duration_months,
        l.total_amount,
        l.amount_paid,
        l.balance,
        l.status,
      ]);
    }
  }
  if (["transactions", "report", "member-transactions"].includes(type)) {
    if (rows.length) rows.push([]);
    rows.push([
      "Entry ID",
      "Reference",
      "Timestamp (UTC)",
      "Member ID",
      "Full name",
      "Wallet",
      "Type",
      "Direction",
      "Savings action",
      "Amount (NGN)",
      "Status",
      "Wallet mode",
    ]);
    for (const e of entries)
      if (type !== "member-transactions" || e.scope === "member")
        rows.push([
          e.id,
          e.ref,
          new Date(e.date).toISOString(),
          e.code,
          e.name,
          e.scope,
          e.type,
          e.direction,
          e.savings,
          e.amount,
          e.status,
          mode,
        ]);
  }
  return rows;
}
export async function downloadRecords(request: Request, type: string) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const fail = (status: number, error: string) =>
    Response.json({ error }, { status, headers });
  if (!types.includes(type)) return fail(404, "Unknown export.");
  const query = new URL(request.url).searchParams;
  let p: Period;
  try {
    p = period(query.get("from") || "", query.get("to") || "");
  } catch {
    return fail(400, "Choose a valid date range.");
  }
  try {
    const actor = await staffOwner();
    if (!actor)
      return fail(403, "Only an active cooperative owner can export records.");
    if (
      !staffSubscriptionActive(actor.organization) ||
      !getSubscriptionLimits(actor.organization.subscription_plan).hasDataExport
    )
      return fail(
        403,
        "An active Standard or Premium subscription is required.",
      );
    const data = await loadRecords(actor.organizationId, {
      contacts: ["members", "report"].includes(type),
      loans: ["loans", "report", "summary"].includes(type),
    });
    if (query.has("mode") && query.get("mode") !== data.mode)
      return fail(409, "Wallet mode changed. Refresh before exporting.");
    const excel=query.get("format")==="xlsx";
    const rows=exportRows(data,p,type);
    const body=excel?workbook(rows):csv(rows);
    await recordAdminEvent(request, actor, "reports.export", "success", {
      type,
      mode: data.mode,
      ...p,
    });
    return new Response(body, {
      headers: {
        ...headers,
        "Content-Type": excel?excelType:"text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="CoovantaOS-' +
          type +
          "-" +
          data.mode +
          "-" +
          day(Date.now()) +
          (excel?'.xlsx"':'.csv"'),
      },
    });
  } catch {
    return fail(503, "Export unavailable. Refresh and try again.");
  }
}
