import { walletMode } from "@/lib/cooperative-wallet";
export { walletMode as programmeMode };
export async function programmeMetrics(
  db: any,
  org: string,
  rows: Record<string, any>[],
) {
  if (!rows.length) return rows;
  const { data, error } = await db.rpc("programme_mode_metrics", {
    p_org: org,
    p_programs: rows.map((p) => p.id),
  });
  if (error || !Array.isArray(data))
    throw Error("Programme totals unavailable");
  const metrics = new Map(data.map((p: any) => [p.id, p]));
  return rows.map((p) => ({ ...p, ...metrics.get(p.id) }));
}
