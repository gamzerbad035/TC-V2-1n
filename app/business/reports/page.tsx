import Link from "next/link";
import { notFound } from "next/navigation";
import { businessAccess } from "@/lib/business/server";
import { PrintReceipt } from "@/components/business/print";

export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; branch?: string }>;
}) {
  const access = await businessAccess();
  if (!access) notFound();
  const { actor, org, db } = access;
  const q = await searchParams;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const date = (v: string | undefined) =>
    v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : today;
  const from = date(q.from),
    to = date(q.to);
  const [branches, result] = await Promise.all([
    db.from("business_branches").select("id,name").eq("organization_id", org),
    db.rpc("business_summary", {
      p_org: org,
      p_actor: actor.userId,
      p_start: from,
      p_end: to,
      p_branch: q.branch || null,
    }),
  ]);
  const labels: Record<string, string> = {
    transactions: "Transactions",
    sales: "Gross sales",
    refunds: "Refunds",
    revenue: "Net revenue",
    cost: "Cost of goods sold",
    gross: "Gross profit",
    expenses: "Operating expenses",
    net: "Net operating result",
  };
  return (
    <main id="business-receipt" className="mx-auto max-w-4xl space-y-5 p-6">
      <nav>
        <Link href="/business">← Business Operations</Link>
      </nav>
      <h1 className="text-2xl font-bold">Business report</h1>
      <p>
        {from} – {to} · Africa/Lagos
      </p>
      <form className="flex flex-wrap gap-3 print:hidden">
        <label>
          From <input type="date" name="from" defaultValue={from} />
        </label>
        <label>
          To <input type="date" name="to" defaultValue={to} />
        </label>
        <select aria-label="Branch" name="branch" defaultValue={q.branch ?? ""}>
          <option value="">All branches</option>
          {branches.data?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <button>Apply filters</button>
      </form>
      {result.error ? (
        <p>Check the dates and branch, then retry.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-4">
          {Object.entries(labels).map(([key, name]) => (
            <div className="rounded border p-3" key={key}>
              <dt>{name}</dt>
              <dd className="text-xl">
                {result.data[key] == null
                  ? "Cost unavailable"
                  : key === "transactions"
                    ? result.data[key]
                    : new Intl.NumberFormat("en-NG", {
                        style: "currency",
                        currency: "NGN",
                      }).format(result.data[key])}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <PrintReceipt />
    </main>
  );
}
