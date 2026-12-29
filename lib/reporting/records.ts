export type Period = { from: string; to: string };
export type Entry = {
  id: string;
  date: string;
  ref: string;
  type: string;
  status: string;
  amount: number;
  direction: string;
  savings?: "deposit" | "withdraw";
  scope: "member" | "operating" | "other";
  code: string;
  name: string;
};
export type Person = {
  id: string;
  member_id: string;
  full_name: string;
  status: string;
  created_at: string;
  email?: string;
  phone?: string;
};
export type Loan = {
  id: string;
  member_id: string;
  loan_amount: number;
  balance: number;
  amount_paid: number;
  total_amount: number;
  status: string;
  created_at: string;
  duration_months: number;
  interest_rate: number;
};
export type Records = {
  mode: "live" | "test";
  members: Person[];
  balances: Map<string, number>;
  loans: Loan[];
  entries: Entry[];
};

export const money = (v: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(
    v,
  );
export const label = (v: string) => v.replaceAll("_", " ");
export function kobo(v: unknown) {
  if (
    v == null ||
    v === "" ||
    !Number.isSafeInteger(Math.round(Number(v) * 100))
  )
    throw Error("Amount unavailable");
  return Math.round(Number(v) * 100);
}
export function total<T>(rows: T[], value: (row: T) => number) {
  const sum = rows.reduce((n, r) => n + kobo(value(r)), 0);
  if (!Number.isSafeInteger(sum)) throw Error("Total too large");
  return sum / 100;
}
const localDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Lagos",
  dateStyle: "short",
});
export function day(date: string | number) {
  return localDay.format(new Date(date));
}
export function period(from = "", to = ""): Period {
  for (const value of [from, to]) {
    if (!value) continue;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value
    )
      throw Error("Invalid date");
  }
  if (from && to && from > to) throw Error("Invalid dates");
  return { from, to };
}
export function within(date: string, p: Period) {
  const d = day(date);
  return (!p.from || d >= p.from) && (!p.to || d <= p.to);
}
export const activeLoan = (l: Loan) =>
  ["active", "disbursed", "overdue", "defaulted"].includes(l.status);
export function filterRecords(source: Records, p: Period): Records {
  return {
    ...source,
    members: source.members.filter((r) => within(r.created_at, p)),
    loans: source.loans.filter((r) => within(r.created_at, p)),
    entries: source.entries.filter((r) => within(r.date, p)),
  };
}
const oneDay = 86400000;
export function previousPeriod(p: Period, today: string): Period | null {
  if (!p.from) return null;
  const first = Date.parse(p.from);
  const days = (Date.parse(p.to || today) - first) / oneDay + 1;
  if (days <= 0 || first - days * oneDay < Date.parse("1900-01-01")) return null;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { from: iso(first - days * oneDay), to: iso(first - oneDay) };
}

export function presets(today: string) {
  const from = (days: number) => new Date(Date.parse(today) - (days - 1) * oneDay).toISOString().slice(0, 10);
  return [
    { label: "30 days", from: from(30), to: today },
    { label: "90 days", from: from(90), to: today },
    { label: "This year", from: today.slice(0, 4) + "-01-01", to: today },
    { label: "All time", from: "", to: "" },
  ];
}

export function summary(data: Records, p: Period, today = day(Date.now())) {
  const { members, loans, entries } = filterRecords(data, p);
  const posted = entries.filter(
    (r) => r.scope === "member" && r.status === "completed",
  );
  const deposits = posted.filter((r) => r.type === "deposit");
  const repayments = posted.filter((r) => r.type === "loan_repayment");
  const open = loans.filter(activeLoan);
  const stats = {
    registrations: members.length,
    active: members.filter((m) => m.status === "active").length,
    deposits: total(deposits, (r) => r.amount),
    repayments: total(repayments, (r) => r.amount),
    outstanding: total(open, (l) => l.balance),
    open: open.length,
    completed: posted.length,
    pending: entries.filter(
      (e) => e.scope === "member" && e.status === "pending",
    ).length,
  };
  const earlier = previousPeriod(p, today);
  let previous = null;
  if (earlier) {
    const prior = data.entries.filter(e =>
      e.scope === "member" && e.status === "completed" && within(e.date, earlier));
    previous = {
      ...earlier,
      deposits: total(prior.filter(e => e.type === "deposit"), e => e.amount),
      repayments: total(prior.filter(e => e.type === "loan_repayment"), e => e.amount),
      registrations: data.members.filter(m => within(m.created_at, earlier)).length,
    };
  }
  const exposure = ["active", "disbursed", "overdue", "defaulted"].map(status => {
    const rows = open.filter(l => l.status === status);
    return { status, count: rows.length, amount: total(rows, l => l.balance) };
  }).filter(r => r.count > 0).sort((a,b) => b.amount - a.amount);
  const savingsIn = total(posted.filter(r => r.savings === "deposit"), r => r.amount);
  const savingsOut = total(posted.filter(r => r.savings === "withdraw"), r => r.amount);
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(name => ({ name, count: 0 }));
  for (const entry of posted) {
    const weekday = new Date(day(entry.date)).getUTCDay();
    weekdays[(weekday + 6) % 7].count++;
  }
  // Choose a readable interval even when one registration predates the current year.
  const dates = [
    ...members.map((m) => day(m.created_at)),
    ...loans.map((l) => day(l.created_at)),
    ...posted.map((r) => day(r.date)),
  ];
  const start =
    p.from || dates.reduce((x, y) => (x < y ? x : y), p.to || today);
  const end = p.to || today;
  const span = (Date.parse(end) - Date.parse(start)) / 86400000;
  const length = span > 731 ? 4 : span > 31 ? 7 : 10;
  const buckets = new Map<
    string,
    {
      date: string;
      deposits: number;
      repayments: number;
      registrations: number;
      applications: number;
      saved: number;
      released: number;
    }
  >();
  function bucket(date: string) {
    const key = date.slice(0, length);
    if (!buckets.has(key))
      buckets.set(key, {
        date: key,
        deposits: 0,
        repayments: 0,
        registrations: 0,
        applications: 0,
        saved: 0,
        released: 0,
      });
    return buckets.get(key)!;
  }
  const cursor = new Date(start);
  if (length < 10) cursor.setUTCDate(1);
  if (length === 4) cursor.setUTCMonth(0);
  while (cursor.getTime() <= Date.parse(end)) {
    bucket(cursor.toISOString());
    if (length === 10) cursor.setUTCDate(cursor.getUTCDate() + 1);
    else cursor.setUTCMonth(cursor.getUTCMonth() + (length === 7 ? 1 : 12));
  }
  for (const r of deposits) bucket(day(r.date)).deposits += kobo(r.amount);
  for (const r of repayments) bucket(day(r.date)).repayments += kobo(r.amount);
  for (const m of members) bucket(day(m.created_at)).registrations++;
  for (const loan of loans) bucket(day(loan.created_at)).applications++;
  for (const entry of posted) {
    if (entry.savings === "deposit") bucket(day(entry.date)).saved += kobo(entry.amount);
    if (entry.savings === "withdraw") bucket(day(entry.date)).released += kobo(entry.amount);
  }
  let registrationsToDate = 0;
  const trend = Array.from(buckets.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({
      ...r,
      saved: r.saved / 100,
      released: r.released / 100,
      registrationsToDate: (registrationsToDate += r.registrations),
      deposits: r.deposits / 100,
      repayments: r.repayments / 100,
    }));
  function breakdown(rows: { status: string }[]) {
    const values = new Map<string, number>();
    for (const { status } of rows)
      values.set(status, (values.get(status) || 0) + 1);
    return Array.from(values, ([name, value]) => ({
      name: label(name),
      value,
    })).sort((a, b) => b.value - a.value);
  }
  return {
    stats,
    previous,
    exposure,
    savingsIn,
    savingsOut,
    applications: loans.length,
    weekdays,
    trend,
    memberStatus: breakdown(members),
    loanStatus: breakdown(loans),
    entryStatus: breakdown(entries.filter((r) => r.scope === "member")),
    mode: data.mode,
  };
}
