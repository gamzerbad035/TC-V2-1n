import { createAdminClient } from "@/lib/supabase/server";
export async function staffTestLedger(
  org: string,
  role: string,
  since: string,
  page: number,
  countOnly = false,
) {
  const db = createAdminClient();
  const cashier = role === "cashier";
  let deposits = db
    .from("test_wallet_entries")
    .select("id,member_id,amount,provider_fee,reference,created_at", {
      count: "exact",
      head: countOnly,
    })
    .eq("organization_id", org)
    .gte("created_at", since)
    .order("created_at", { ascending: false });
  if (cashier) deposits = deposits.not("member_id", "is", null);
  let operations = db
    .from("test_wallet_operations")
    .select("id,member_id,kind,amount,reference,note,status,created_at", {
      count: "exact",
      head: countOnly,
    })
    .eq("organization_id", org)
    .gte("created_at", since)
    .order("created_at", { ascending: false });
  if (countOnly) operations = operations.eq("status", "completed");
  const [d, o] = await Promise.all([
    countOnly ? deposits : deposits.range(0, page * 25 - 1),
    cashier
      ? Promise.resolve({ data: [], count: 0, error: null })
      : countOnly
        ? operations
        : operations.range(0, page * 25 - 1),
  ]);
  if (d.error || o.error) throw Error("Financial records unavailable");
  const rows = [
    ...(d.data || []).map((x) => ({
      ...x,
      amount: Number(x.amount) - Number(x.provider_fee),
      transaction_type: "deposit",
      status: "completed",
      reference_number: x.reference,
      description: "Verified wallet deposit",
    })),
    ...(o.data || []).map((x) => ({
      ...x,
      transaction_type: x.kind,
      reference_number: x.reference,
      description: x.note || x.kind,
    })),
  ].sort(
    (a, b) =>
      Date.parse(b.created_at) - Date.parse(a.created_at) ||
      a.id.localeCompare(b.id),
  );
  return {
    rows: rows.slice((page - 1) * 25, page * 25),
    count: (d.count || 0) + (o.count || 0),
  };
}
