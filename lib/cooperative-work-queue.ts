import type { createAdminClient } from "@/lib/supabase/server";
type Database = ReturnType<typeof createAdminClient>;
type Mode = "test" | "live" | null;

// Reuse the authenticated tenant and the wallet's actual mode. A failed count
// must never look like an empty queue or silently fall back to live data.
async function count(
  db: Database,
  org: string,
  table: string,
  filters: Record<string, string>,
  mode?: Mode,
  legacy = false,
) {
  if (mode === null) return null;
  try {
    let query = db
      .from(table)
      .select("id", { head: true, count: "exact" })
      .eq("organization_id", org);
    if (legacy)
      query = query
        .in("status", ["pending", "approved"])
        .or("release_destination.is.null,release_destination.neq.wallet");
    if (mode) query = query.eq("financial_mode", mode);
    for (const [field, value] of Object.entries(filters))
      query = query.eq(field, value);
    const result = await query;
    return result.error ? null : (result.count ?? null);
  } catch {
    return null;
  }
}

export async function savingsQueue(db: Database, org: string, mode: Mode) {
  const [personal, releases, programme, legacy] = await Promise.all([
    count(
      db,
      org,
      "withdrawal_requests",
      { status: "pending", release_destination: "wallet" },
      mode,
    ),
    count(
      db,
      org,
      "withdrawal_requests",
      { status: "approved", release_destination: "wallet" },
      mode,
    ),
    count(
      db,
      org,
      "savings_contribution_requests",
      { request_type: "withdrawal", status: "pending" },
      mode,
    ),
    count(db, org, "withdrawal_requests", {}, mode, true),
  ]);
  return { personal, releases, programme, legacy };
}
export async function loanQueue(db: Database, org: string) {
  const [applications, offers] = await Promise.all([
    count(db, org, "loans", { status: "pending" }),
    count(db, org, "loans", { status: "approved" }),
  ]);
  return { applications, offers };
}
export type WorkQueue = Awaited<ReturnType<typeof savingsQueue>> &
  Awaited<ReturnType<typeof loanQueue>>;
