import { createAdminClient } from "@/lib/supabase/server";
import Link from "@/components/shared/navigation-link";
import { PayoutRefresh } from "./payout-refresh";
export async function PayoutActivity({
  org,
  mode,
  managed,
}: {
  org: string;
  mode: string;
  managed: boolean;
}) {
  const { data, error } = await createAdminClient()
    .from(
      mode === "test"
        ? "test_wallet_operations"
        : "cooperative_wallet_operations",
    )
    .select("reference,status,amount,created_at")
    .eq("organization_id", org)
    .eq("kind", "payout")
    .order("created_at", { ascending: false })
    .limit(5);
  if (!error && !data?.length) return null;
  const labels: Record<string, string> = {
    pending: "Reserved · awaiting confirmation",
    completed: "Paid",
    failed: "Failed · funds returned",
    reversed: "Reversed",
  };
  return (
    <section className="mb-4 rounded-2xl border bg-white p-5 text-sm text-slate-700">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-semibold text-blue-950">
          {mode === "test"
            ? "Simulated withdrawals"
            : "Recent bank withdrawals"}
        </h2>
        <Link
          className="font-medium text-blue-700"
          href="/auth/cooperative/wallet"
        >
          Open wallet →
        </Link>
      </div>
      <p className="my-2 text-xs">
        {mode === "test"
          ? "Test funds only."
          : (managed ? "Managed Paystack" : "Your Paystack") +
            " · Only withdrawals requested through this wallet appear here."}
      </p>
      {error && <p role="alert">Could not load withdrawal history.</p>}
      {data?.map((p) => (
        <div
          className="grid gap-1 border-t py-3 sm:grid-cols-3"
          key={p.reference}
        >
          <div>
            <p>
              {new Date(p.created_at).toLocaleString("en-GB", {
                timeZone: "Africa/Lagos",
              })}{" "}
              WAT
            </p>
            <small className="break-all text-slate-500">{p.reference}</small>
          </div>
          <strong className="sm:text-center">
            {Number(p.amount).toLocaleString("en-NG", {
              style: "currency",
              currency: "NGN",
            })}
          </strong>
          <p className="sm:text-right">{labels[p.status] || p.status}</p>
        </div>
      ))}
      {data?.some((p) => p.status === "pending") && <PayoutRefresh />}
    </section>
  );
}
