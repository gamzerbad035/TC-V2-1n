import { createAdminClient } from "@/lib/supabase/server";
import { walletMode } from "@/lib/cooperative-wallet";
import {
  type Entry,
  type Loan,
  type Person,
  type Records,
  kobo,
  total,
} from "./records";

// Keyset pagination also works when a deployment caps responses below 500 rows.
export async function readRows<T>(
  db: ReturnType<typeof createAdminClient>,
  org: string,
  table: string,
  fields: string,
  key = "id",
) {
  const result: T[] = [];
  let cursor = "";
  for (;;) {
    let query = db
      .from(table)
      .select(fields)
      .eq("organization_id", org)
      .order(key)
      .limit(500);
    if (cursor) query = query.gt(key, cursor);
    const { data, error } = await query;
    if (error || !data) throw Error("Records unavailable: " + table);
    if (!data.length) return result;
    const next = (data.at(-1) as unknown as Record<string, string>)[key];
    if (!next || next === cursor) throw Error("Could not read all records");
    cursor = next;
    result.push(...(data as unknown as T[]));
  }
}
// Personal goals keep live amounts on the plan. Simulated movements stay in
// the test snapshot. Programme enrolments instead have one row per mode.
export async function personalSavings(
  db: ReturnType<typeof createAdminClient>,
  org: string,
  snapshot: { mode: "live" | "test"; wallet: Record<string, unknown> },
) {
  if (snapshot.mode === "test")
    return kobo(snapshot.wallet.member_savings_funds) / 100;
  const plans = await readRows<{ current_amount: number }>(
    db,
    org,
    "savings_plans",
    "id,current_amount",
  );
  return total(plans, (p) => p.current_amount);
}
export async function liveProgrammeSavings(
  db: ReturnType<typeof createAdminClient>,
  org: string,
) {
  const rows = await readRows<{
    enrolled_amount: number;
    financial_mode: string;
  }>(
    db,
    org,
    "member_program_enrollments",
    "id,enrolled_amount,financial_mode",
  );
  return total(
    rows.filter((e) => e.financial_mode === "live"),
    (e) => e.enrolled_amount,
  );
}
type Base = {
  id: string;
  member_id: string | null;
  amount: number;
  created_at: string;
};
// Match only explicit savings actions. Ordinary transfers and contributions
// share the same transaction types as savings in the live wallet.
function savingsAction(type: string, action?: string | null, programme?: string | null): Entry["savings"] {
  if (type === "savings_deposit" || (type === "transfer" && action === "savings_deposit")) return "deposit";
  if (type === "savings_withdrawal" || (type === "transfer" && action === "savings_withdrawal")) return "withdraw";
  if (type === "contribution" && (programme === "deposit" || programme === "withdraw")) return programme;
  return undefined;
}
type Movement = Base & { reference: string; action: string };
export async function loadRecords(
  org: string,
  options: { loans?: boolean; contacts?: boolean } = {},
): Promise<Records> {
  const db = createAdminClient();
  const rows = <T>(table: string, fields: string, key?: string) =>
    readRows<T>(db, org, table, fields, key);
  const [mode, members, loans] = await Promise.all([
    walletMode(org),
    rows<Person>(
      "members",
      "id,member_id,full_name,status,created_at" +
        (options.contacts ? ",email,phone" : ""),
    ),
    options.loans
      ? rows<Loan>(
          "loans",
          "id,member_id,loan_amount,balance,amount_paid,total_amount,status,created_at,duration_months,interest_rate",
        )
      : Promise.resolve([] as Loan[]),
  ]);
  const directory = new Map(members.map((m) => [m.id, m]));
  const balances = new Map<string, number>();
  const entries: Entry[] = [];
  function add(
    row: Base,
    ref: string,
    type: string,
    direction: string,
    status: string,
    scope: Entry["scope"],
    savings?: Entry["savings"],
  ) {
    const person = row.member_id ? directory.get(row.member_id) : undefined;
    entries.push({
      id: row.id,
      date: row.created_at,
      ref: ref || "",
      type,
      status: status || "unknown",
      direction,
      scope,
      savings,
      amount: kobo(row.amount) / 100,
      code: person?.member_id || "",
      name: person?.full_name || "",
    });
    if (
      mode === "test" &&
      scope === "member" &&
      row.member_id &&
      status === "completed"
    ) {
      const previous = kobo(balances.get(row.member_id) ?? 0);
      balances.set(
        row.member_id,
        (previous + (direction === "credit" ? 1 : -1) * kobo(row.amount)) / 100,
      );
    }
  }
  if (mode === "live") {
    const [wallets, operating, transactions] = await Promise.all([
      rows<{ id: string; member_id: string; balance: number }>(
        "member_wallets",
        "id,member_id,balance",
      ),
      rows<{ id: string }>("cooperative_wallets", "id"),
      rows<
        Base & {
          wallet_id: string;
          reference_number: string;
          transaction_type: string;
          status: string;
          direction: string;
          savings_action: string | null;
          programme_action: string | null;
        }
      >(
        "transactions",
        "id,member_id,wallet_id,reference_number,transaction_type,status,amount,created_at,direction:metadata->>direction,savings_action:metadata->>savings_action,programme_action:metadata->>programme_action",
      ),
    ]);
    const owners = new Map(wallets.map((w) => [w.id, w.member_id]));
    for (const w of wallets) balances.set(w.member_id, kobo(w.balance) / 100);
    for (const t of transactions) {
      // Transfers post one entry on each wallet. A member ID alone would count both.
      const scope =
        t.member_id && owners.get(t.wallet_id) === t.member_id
          ? "member"
          : operating.some((w) => w.id === t.wallet_id)
            ? "operating"
            : "other";
      add(
        t,
        t.reference_number,
        t.transaction_type,
        t.direction || "",
        t.status,
        scope,
        savingsAction(t.transaction_type, t.savings_action, t.programme_action),
      );
    }
  } else {
    const [funding, operations, savings, programmes] = await Promise.all([
      rows<Base & { reference: string; provider_fee: number }>(
        "test_wallet_entries",
        "id,member_id,amount,provider_fee,created_at,reference",
      ),
      rows<Base & { reference: string; kind: string; status: string }>(
        "test_wallet_operations",
        "id,member_id,amount,created_at,reference,status,kind",
      ),
      rows<Movement>(
        "test_savings_movements",
        "id,member_id,amount,created_at,action",
      ),
      rows<Movement>(
        "test_program_movements",
        "reference,member_id,amount,created_at,action",
        "reference",
      ),
    ]);
    for (const t of funding)
      add(
        { ...t, amount: (kobo(t.amount) - kobo(t.provider_fee)) / 100 },
        t.reference,
        "deposit",
        "credit",
        "completed",
        t.member_id ? "member" : "operating",
      );
    for (const t of operations) {
      add(
        t,
        t.reference,
        t.kind === "payout" ? "withdrawal" : "transfer",
        "debit",
        t.status,
        "operating",
      );
      if (t.kind === "transfer" && t.member_id)
        add(
          { ...t, id: t.id + "-member" },
          t.reference,
          "transfer",
          "credit",
          t.status,
          "member",
        );
    }
    for (const t of savings)
      add(
        t,
        "SAV-" + t.member_id + "-" + t.id,
        "transfer",
        t.action === "deposit" ? "debit" : "credit",
        "completed",
        "member",
        t.action === "deposit" || t.action === "withdraw" ? t.action : undefined,
      );
    for (const t of programmes)
      add(
        { ...t, id: t.reference },
        t.reference,
        "contribution",
        t.action === "deposit" ? "debit" : "credit",
        "completed",
        "member",
        t.action === "deposit" || t.action === "withdraw" ? t.action : undefined,
      );
  }
  entries.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return { mode, members, balances, loans, entries };
}
