import { redirect } from "next/navigation";
import { cashierAccess } from "@/lib/business/server";
import { Register } from "@/components/business/register";
export default async function Cashier() {
  const access = await cashierAccess();
  if (!access) redirect("/business/login");
  const { org, db, branch } = access;
  const [products, branches, stock] = await Promise.all([
    db
      .from("business_products")
      .select("id,name,sku,barcode,category,kind,price")
      .eq("organization_id", org)
      .eq("archived", false)
      .order("name"),
    db
      .from("business_branches")
      .select("id,name")
      .eq("organization_id", org)
      .eq("id", branch),
    db
      .from("business_stock")
      .select("branch_id,product_id,quantity")
      .eq("organization_id", org)
      .eq("branch_id", branch),
  ]);
  if (products.error || branches.error || stock.error)
    throw Error("Register unavailable.");
  return (
    <main className="mx-auto max-w-6xl space-y-4 p-6">
      <h1 className="text-2xl font-semibold">
        {branches.data[0]?.name} · Cash register
      </h1>
      <Register
        products={products.data}
        stock={stock.data}
        branches={branches.data}
      />
    </main>
  );
}
