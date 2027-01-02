import type { createAdminClient } from "@/lib/supabase/server";
import { kobo } from "@/lib/reporting/records";

type Db = ReturnType<typeof createAdminClient>;
type Snapshot = { mode: "live" | "test"; wallet: Record<string, unknown> };
type Credit = {
  name: string;
  code: string;
  date: string;
  net: number;
  fee: number | null;
};
export type MemberFunds = {
  balance: number | null;
  deposits: Credit[] | null;
};

async function latest(db: Db, org: string, mode: Snapshot["mode"]) {
  // The operating ledger can include a member ID. Only accept entries for
  // a wallet that actually belongs to that member in this cooperative.
  const test = mode === "test";
  const query = test
    ? db
        .from("test_wallet_entries")
        .select("id,member_id,amount,provider_fee,created_at")
    : db
        .from("transactions")
        .select(
          "id,member_id,wallet_id,amount,provider_fee:metadata->>provider_fee,created_at",
        )
        .eq("status", "completed")
        .eq("transaction_type", "deposit");
  const { data, error } = await query
    .eq("organization_id", org)
    .not("member_id", "is", null)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(12);
  if (error || !data) throw Error("Deposit history unavailable");
  if (!data.length) return [];
  const ids = [...new Set(data.map((t) => t.member_id))];
  const [members, wallets] = await Promise.all([
    db
      .from("members")
      .select("id,full_name,member_id")
      .eq("organization_id", org)
      .in("id", ids),
    test
      ? null
      : db
          .from("member_wallets")
          .select("id,member_id")
          .eq("organization_id", org)
          .in("member_id", ids),
  ]);
  if (
    members.error ||
    !members.data ||
    wallets?.error ||
    (!test && !wallets?.data)
  )
    throw Error("Member details unavailable");
  const directory = new Map(members.data.map((m) => [m.id, m]));
  const owners = new Map(wallets?.data?.map((w) => [w.id, w.member_id]));
  const result: Credit[] = [];
  for (const row of data) {
    const member = directory.get(row.member_id);
    if (!member || (!test && (!("wallet_id" in row) || owners.get(row.wallet_id) !== row.member_id)))
      continue;
    const fee = row.provider_fee == null ? null : kobo(row.provider_fee);
    // Test funding stores gross amounts. Posted live deposits already include the fee deduction.
    const net = kobo(row.amount) - (test ? (fee ?? 0) : 0);
    if (
      net <= 0 ||
      (fee !== null && fee < 0) ||
      !Number.isFinite(Date.parse(row.created_at))
    )
      throw Error("Invalid deposit");
    result.push({
      name: member.full_name,
      code: member.member_id,
      date: row.created_at,
      net: net / 100,
      fee: fee === null ? null : fee / 100,
    });
    if (result.length === 3) break;
  }
  return result;
}

export async function memberFunds(
  db: Db,
  org: string,
  snapshot: Snapshot,
): Promise<MemberFunds> {
  const [balance, deposits] = await Promise.all([
    (async () => {
      if (snapshot.mode === "test")
        return kobo(snapshot.wallet.member_wallet_funds) / 100;
      const { data, error } = await db.rpc("cooperative_funds_summary", {
        p_org: org,
      });
      if (error) throw error;
      return kobo(data?.member_wallet_funds) / 100;
    })().catch(() => null),
    latest(db, org, snapshot.mode).catch(() => null),
  ]);
  return { balance, deposits };
}
