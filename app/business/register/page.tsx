import { redirect } from "next/navigation";
import Link from "next/link";
import { businessAccess, cashierAccess } from "@/lib/business/server";
import { Register } from "@/components/business/register";
async function loadRows<T>(
  page: (
    start: number,
    end: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  for (let start = 0; ; start += 500) {
    const result = await page(start, start + 499);
    if (result.error || !result.data) throw Error("Register unavailable.");
    rows.push(...result.data);
    if (result.data.length < 500) return rows;
  }
}
export default async function Cashier() {
  const owner = await businessAccess();
  const access = owner ?? (await cashierAccess());
  if (!access) redirect("/business/login");
  const { org, db } = access;
  const branch = "branch" in access ? access.branch : null;
  let locations = db
    .from("business_branches")
    .select("id,name")
    .eq("organization_id", org);
  let levels = db
    .from("business_stock")
    .select("branch_id,product_id,quantity")
    .eq("organization_id", org);
  if (branch) {
    locations = locations.eq("id", branch);
    levels = levels.eq("branch_id", branch);
  }
  const [products, branches, stock] = await Promise.all([
    loadRows((start, end) =>
      db
        .from("business_products")
        .select("id,name,sku,barcode,category,kind,price")
        .eq("organization_id", org)
        .eq("archived", false)
        .order("name")
        .order("id")
        .range(start, end),
    ),
    locations,
    loadRows((start, end) =>
      levels.order("branch_id").order("product_id").range(start, end),
    ),
  ]);
  if (branches.error) throw Error("Register unavailable.");
  return (
    <main className="mx-auto max-w-6xl space-y-4 p-6">
      {owner && (
        <nav className="flex justify-between text-sm text-primary">
          <Link href="/business">← Dashboard</Link>
          <a href="/business-terminal/index.html">Offline cash till</a>
        </nav>
      )}
      <h1 className="text-2xl font-semibold">Sales register</h1>
      <Register products={products} stock={stock} branches={branches.data} />
    </main>
  );
}
