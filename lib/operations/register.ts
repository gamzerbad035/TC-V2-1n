import {
  accounts,
  names,
  entries,
  type Account,
  type Action,
  type Allocation,
  type Claim,
  type Due,
  type Item,
  type Meeting,
  type Person,
  type Role,
  type Snapshot,
  money,
} from "./model";
export type Details = {
  note?: string;
  month?: string;
  roster?: string[];
  units?: number;
  choice?: string;
  date?: string;
  title?: string;
  venue?: string;
  quorum?: number;
  threshold?: number;
  allocations?: Allocation[];
  outcome?: Meeting["phase"];
};
export type Entry = {
  kind: Action;
  amount: number;
  member_id: string | null;
  reference: string | null;
  parent_id: string | null;
  debit: Account | null;
  credit: Account | null;
  details: Details;
};
export type RecordRow = Entry & {
  seq: number;
  request_id: string;
  created_at: string;
};
export type Context = {
  role: Role;
  actor: string;
  mode: "test" | "live";
  people: Person[];
  history: RecordRow[];
  legacy: number;
};
export class Invalid extends Error {}
function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Invalid(reason);
}
function safe(n: number) {
  check(
    Number.isSafeInteger(n) && Math.abs(n) <= 900000000000000,
    "This amount exceeds the register limit.",
  );
  return n === 0 ? 0 : n;
}
export function parseMoney(input: string) {
  check(
    /^\d{1,12}(\.\d{1,2})?$/.test(input),
    "Use a positive naira amount with at most two decimal places.",
  );
  const [whole, part = ""] = input.split(".");
  const n = Number(whole) * 100 + Number(part.padEnd(2, "0"));
  check(n > 0, "Enter an amount greater than zero.");
  return safe(n);
}
function integer(input: string, max: number) {
  const n = Number(input);
  check(
    /^\d+$/.test(input) && Number.isSafeInteger(n) && n > 0 && n <= max,
    "Enter a whole number from 1 to " + max + ".",
  );
  return n;
}
export function allocate(
  amount: number,
  shares: { member: string; units: number }[],
): Allocation[] {
  const total = shares.reduce((sum, s) => safe(sum + s.units), 0);
  check(
    total > 0,
    "Issue and verify share capital before proposing a dividend.",
  );
  const rows = shares
    .map((s) => {
      const numerator = BigInt(amount) * BigInt(s.units);
      return {
        member: s.member,
        amount: Number(numerator / BigInt(total)),
        remainder: Number(numerator % BigInt(total)),
      };
    })
    .sort(
      (a, b) => b.remainder - a.remainder || a.member.localeCompare(b.member),
    );
  const extra = amount - rows.reduce((sum, s) => sum + s.amount, 0);
  return rows
    .map((r, i) => ({
      member: r.member,
      amount: r.amount + Number(i < extra),
      paid: false,
    }))
    .filter((r) => r.amount > 0);
}
const sum = (rows: { amount: number }[]) =>
  rows.reduce((s, e) => safe(s + e.amount), 0);
export function register(ctx: Context) {
  const { history: rows, people, role, actor, mode } = ctx;
  const owner = role === "owner";
  const version = rows.at(-1)?.seq ?? 0;
  check(
    version === rows.length,
    "The register is incomplete. Refresh to try again.",
  );
  const directory = new Map(people.map((p) => [p.id, p]));
  const links = new Map<string, RecordRow[]>(),
    units = new Map<string, number>();
  const history: Item[] = [];
  const balances = Object.fromEntries(
    Object.keys(accounts).map((a) => [a, 0]),
  ) as Record<Account, number>;
  for (const row of rows) {
    if (row.parent_id) {
      const related = links.get(row.parent_id) ?? [];
      related.push(row);
      links.set(row.parent_id, related);
    }
    if (row.kind === "issue" && row.member_id)
      units.set(
        row.member_id,
        safe((units.get(row.member_id) ?? 0) + row.details.units!),
      );
    if (row.debit && row.credit) {
      balances[row.debit] = safe(balances[row.debit] + row.amount);
      balances[row.credit] = safe(balances[row.credit] - row.amount);
    }
    if (
      (owner || row.member_id === actor) &&
      row.kind !== "vote" &&
      row.kind !== "attend"
    ) {
      history.push({
        id: row.request_id,
        seq: row.seq,
        member: row.member_id || "",
        parent: row.parent_id || "",
        label:
          row.kind === "close" && row.amount > 0
            ? "Dividend declared"
            : entries[row.kind],
        kind: row.kind,
        date: row.created_at,
        amount: row.amount,
        note: row.details.note ?? row.details.month ?? row.details.title ?? "",
        ref: row.reference ?? "",
        debit: row.debit ?? undefined,
        credit: row.credit ?? undefined,
      });
    }
  }
  const related = (id: string) => links.get(id) ?? [];
  const unit = rows.find((x) => x.kind === "price")?.amount ?? 0;
  const shares = Array.from(units, ([member, quantity]) => ({
    member,
    units: quantity,
    amount: safe(quantity * unit),
  }));
  const claims: Claim[] = [],
    dues: Due[] = [],
    meetings: Meeting[] = [];
  for (const row of rows) {
    const id = row.request_id,
      d = row.details,
      children = related(id);
    if (row.kind === "cycle") {
      const grouped = new Map<string, RecordRow[]>();
      for (const e of children) {
        const key = e.member_id!;
        const items = grouped.get(key) ?? [];
        items.push(e);
        grouped.set(key, items);
      }
      for (const member of d.roster!) {
        if (!owner && member !== actor) continue;
        const entries = grouped.get(member) ?? [];
        const balance =
          row.amount -
          sum(
            entries.filter((e) => e.kind === "receipt" || e.kind === "payroll"),
          );
        const consent = entries
          .filter((e) =>
            ["consent", "revoke", "receipt", "payroll"].includes(e.kind),
          )
          .at(-1);
        dues.push({
          id,
          member,
          month: d.month!,
          amount: row.amount,
          balance,
          authorised: balance > 0 && consent?.kind === "consent",
          payroll: sum(entries.filter((e) => e.kind === "payroll")),
        });
      }
    } else if (row.kind === "claim") {
      const last = children.at(-1);
      claims.push({
        id,
        member: row.member_id!,
        amount: row.amount,
        reason: d.note!,
        date: row.created_at,
        status:
          last?.kind === "settle"
            ? "Paid"
            : last?.kind === "accept"
              ? "Approved"
              : last?.kind === "decline"
                ? "Declined"
                : "Pending",
        decision: children[0]?.details.note ?? "",
      });
    } else if (row.kind === "meeting") {
      const present = children.filter((e) => e.kind === "attend"),
        votes = children.filter((e) => e.kind === "vote");
      const proposal = children.find((e) => e.kind === "proposal"),
        end = children.find((e) => e.kind === "close" || e.kind === "cancel");
      const paid = new Set(
        children.filter((e) => e.kind === "dividend").map((e) => e.member_id),
      );
      const phase =
        end?.details.outcome ??
        (children.some((e) => e.kind === "open") ? "Open" : "Scheduled");
      const count = (choice: string) =>
        votes.filter((e) => e.details.choice === choice).length;
      meetings.push({
        id,
        title: d.title!,
        date: d.date!,
        venue: d.venue!,
        agenda: d.note!,
        quorum: d.quorum!,
        threshold: d.threshold!,
        eligible: d.roster!.length,
        attended: present.length,
        cast: votes.length,
        yes: count("Yes"),
        no: count("No"),
        abstain: count("Abstain"),
        minutes: end?.details.note ?? "",
        phase,
        checked: !owner && present.some((e) => e.member_id === actor),
        myVote: owner
          ? ""
          : (votes.find((e) => e.member_id === actor)?.details.choice ?? ""),
        canAttend: !owner && d.roster!.includes(actor),
        distribution: proposal?.amount ?? 0,
        basis: proposal?.details.note ?? "",
        allocations: (proposal?.details.allocations ?? []).map((a) => ({
          ...a,
          paid: paid.has(a.member),
        })),
      });
    }
  }
  const liveProposals = sum(
    meetings
      .filter((m) => ["Scheduled", "Open"].includes(m.phase))
      .map((m) => ({ amount: m.distribution })),
  );
  const surplus = safe(
    -balances.income - balances.expense - balances.allocation - liveProposals,
  );
  const available =
    0 - balances.welfare - sum(claims.filter((c) => c.status === "Approved"));
  const freeCash =
    balances.bank +
    balances.shares +
    balances.welfare +
    balances.dues +
    balances.payable -
    liveProposals;
  function view(): Snapshot {
    const visible = (member: string) => owner || member === actor;
    return {
      role,
      mode,
      version,
      unit,
      people: people.filter((p) => visible(p.id)),
      shares: shares.filter((s) => visible(s.member)),
      history: history.slice().reverse(),
      dues: dues.slice().reverse(),
      claims: claims.filter((c) => visible(c.member)).reverse(),
      balances: owner ? balances : null,
      available: owner ? available : 0,
      surplus: owner ? surplus : 0,
      legacy: owner ? ctx.legacy : 0,
      meetings: meetings
        .filter((m) => owner || m.canAttend)
        .map((m) => ({
          ...m,
          ...(["Open", "Scheduled"].includes(m.phase)
            ? { yes: 0, no: 0, abstain: 0 }
            : {}),
          allocations: m.allocations.filter((a) => visible(a.member)),
        }))
        .reverse(),
    };
  }
  function prepare(input: Record<string, unknown>, now = new Date()): Entry {
    function field(key: string, min = 1, max = 500) {
      const v = input[key];
      check(
        typeof v === "string" &&
          v.trim().length >= min &&
          v.trim().length <= max,
        "Enter " + key + " (" + min + "–" + max + " characters).",
      );
      return v.trim();
    }
    const kind = field("kind") as Action;
    check(Object.hasOwn(names, kind), "Unknown action.");
    check(
      ["attend", "vote", "consent", "revoke", "claim"].includes(kind) ===
        !owner,
      "This action requires a different account.",
    );
    const e: Entry = {
      kind,
      amount: 0,
      member_id: null,
      reference: null,
      parent_id: null,
      debit: null,
      credit: null,
      details: {},
    };
    const d = e.details;
    function member(id = owner ? field("member") : actor) {
      check(
        directory.get(id)?.active,
        "Choose an active member of this cooperative.",
      );
      e.member_id = id;
      return id;
    }
    const amount = () => parseMoney(field("amount"));
    function post(debit: Account, credit: Account, n: number, external = true) {
      check(n > 0, "The posting must be positive.");
      e.debit = debit;
      e.credit = credit;
      e.amount = safe(n);
      safe(balances[debit] + n);
      safe(balances[credit] - n);
      if (credit === "bank")
        check(
          n <= balances.bank,
          "Recorded external bank funds are insufficient.",
        );
      if (external) {
        const ref = field("reference", 3, 80).toUpperCase();
        check(
          /^[A-Z0-9][A-Z0-9._:/-]*$/.test(ref),
          "Use letters, numbers, dash, dot, underscore, slash or colon for the reference.",
        );
        check(
          !rows.some((r) => r.reference === ref),
          "That payment reference has already been recorded.",
        );
        e.reference = ref;
      }
    }
    function roster() {
      const ids = people
        .filter((p) => p.active)
        .map((p) => p.id)
        .sort();
      check(ids.length, "An active member is required.");
      d.roster = ids;
      return ids;
    }
    function parent() {
      const id = field("parent");
      e.parent_id = id;
      return id;
    }
    switch (kind) {
      case "price":
        check(!unit, "Share price is already set.");
        e.amount = amount();
        break;
      case "issue":
        check(unit, "Set a share price first.");
        member();
        d.units = integer(field("units"), 1000000000);
        post("bank", "shares", safe(d.units * unit));
        d.note = d.units + " units";
        break;
      case "cycle":
        d.month = field("month");
        check(
          /^20\d\d-(0[1-9]|1[0-2])$/.test(d.month),
          "Choose a valid month.",
        );
        check(
          !rows.some((r) => r.kind === "cycle" && r.details.month === d.month),
          "This month is already open.",
        );
        e.amount = amount();
        safe(e.amount * roster().length);
        break;
      case "consent":
      case "revoke":
      case "receipt":
      case "payroll": {
        const id = parent(),
          subject = member();
        const due = dues.find((q) => q.id === id && q.member === subject);
        check(
          due && due.balance > 0,
          "No open contribution for this member and month.",
        );
        d.month = due.month;
        if (kind === "consent" || kind === "revoke") {
          check(
            due.authorised === (kind === "revoke"),
            "Payroll authorisation changed.",
          );
          e.amount = due.balance;
        } else {
          const n = amount();
          check(
            n <= due.balance,
            "The amount exceeds this month’s outstanding contribution.",
          );
          if (kind === "payroll")
            check(
              due.authorised && n === due.balance,
              "Payroll requires current member consent and an exact match.",
            );
          else
            check(
              !due.authorised,
              "Revoke payroll authorisation before recording a direct payment.",
            );
          post("bank", "dues", n);
        }
        break;
      }
      case "gift":
        member();
        post("bank", "welfare", amount());
        break;
      case "claim":
        member();
        e.amount = amount();
        d.note = field("reason", 3);
        break;
      case "accept":
      case "decline":
      case "settle": {
        const id = parent(),
          c = claims.find((a) => a.id === id);
        check(
          c && c.status === (kind === "settle" ? "Approved" : "Pending"),
          "This claim is no longer at this stage.",
        );
        member(c.member);
        if (kind === "settle") post("welfare", "bank", c.amount);
        else {
          if (kind === "accept")
            check(
              c.amount <= available,
              "Unreserved welfare funds are insufficient.",
            );
          d.note = field("reason", 3);
          e.amount = c.amount;
        }
        break;
      }
      case "income":
      case "expense": {
        const n = amount();
        d.note = field("reason", 3);
        if (kind === "income") post("bank", "income", n);
        else {
          check(n <= freeCash, "This expense would use reserved funds.");
          post("expense", "bank", n);
        }
        break;
      }
      case "reverse": {
        const id = parent(),
          r = rows.find((v) => v.request_id === id);
        check(
          r &&
            (r.kind === "income" || r.kind === "expense") &&
            !related(id).length,
          "Only unreversed income and expense records can be corrected.",
        );
        if (r.kind === "income")
          check(
            r.amount <= freeCash &&
              (balances.allocation + liveProposals === 0 ||
                r.amount <= surplus),
            "This income supports an existing allocation.",
          );
        d.note = field("reason", 3);
        post(r.credit!, r.debit!, r.amount, false);
        break;
      }
      case "meeting": {
        const n = roster().length;
        d.title = field("title", 3, 100);
        d.venue = field("venue", 3, 180);
        d.note = field("resolution", 5, 1500);
        d.quorum = integer(field("quorum"), n);
        d.threshold = integer(field("threshold"), 100);
        const day = field("date");
        check(
          /^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(day),
          "Enter date and time in WAT.",
        );
        const time = Date.parse(day + ":00+01:00");
        check(
          Number.isFinite(time) &&
            new Date(time + 3600000).toISOString().slice(0, 16) === day &&
            time >= now.getTime() - 60000,
          "Choose a valid current or future meeting time.",
        );
        d.date = new Date(time).toISOString();
        break;
      }
      case "proposal":
      case "open":
      case "attend":
      case "vote":
      case "cancel":
      case "close":
      case "dividend": {
        const id = parent(),
          m = meetings.find((x) => x.id === id);
        check(m, "Meeting unavailable.");
        if (kind === "proposal") {
          check(
            m.phase === "Scheduled" && !m.distribution,
            "Attach one proposal before voting opens.",
          );
          const n = amount();
          check(
            n <= surplus && n <= freeCash,
            "This exceeds the unallocated, recorded surplus.",
          );
          check(
            shares.every((s) => directory.get(s.member)?.active),
            "Resolve inactive shareholdings before allocating.",
          );
          const voters = new Set(
            rows.find((r) => r.request_id === id)!.details.roster,
          );
          check(
            shares.every((s) => voters.has(s.member)),
            "Schedule a new AGM to include all current shareholders.",
          );
          d.allocations = allocate(n, shares);
          e.amount = n;
          d.note = field("reason", 3);
        } else if (kind === "open") {
          check(
            m.phase === "Scheduled" && Date.parse(m.date) <= now.getTime(),
            "Voting can open on or after the scheduled start.",
          );
          d.note = m.title;
        } else if (kind === "cancel") {
          check(
            m.phase === "Scheduled",
            "Only a scheduled AGM can be cancelled.",
          );
          d.note = field("reason", 3);
          d.outcome = "Cancelled";
        } else if (kind === "dividend") {
          const recipient = member(),
            a = m.allocations.find((a) => a.member === recipient);
          check(
            m.phase === "Passed" && a && !a.paid,
            "No unpaid approved dividend for this member.",
          );
          post("payable", "bank", a.amount);
          d.note = m.title;
        } else {
          check(m.phase === "Open", "Voting is not open.");
          if (kind === "close") {
            d.note = field("minutes", 5, 4000);
            d.outcome =
              m.attended < m.quorum
                ? "No quorum"
                : m.yes > 0 && m.yes * 100 >= (m.yes + m.no) * m.threshold
                  ? "Passed"
                  : "Failed";
            if (d.outcome === "Passed" && m.distribution)
              post("allocation", "payable", m.distribution, false);
          } else {
            member();
            check(
              m.canAttend,
              "Only members on this meeting’s register can participate.",
            );
            if (kind === "attend")
              check(!m.checked, "Attendance already recorded.");
            else {
              check(
                m.checked && !m.myVote,
                "Check in first. Each member has one vote.",
              );
              d.choice = field("choice");
              check(
                ["Yes", "No", "Abstain"].includes(d.choice),
                "Select a valid vote.",
              );
            }
          }
        }
        break;
      }
      default:
        throw new Invalid("Unknown action.");
    }
    return e;
  }
  return { view, prepare };
}
