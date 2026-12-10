import {requestTenant} from "@/lib/tenant-host";
import Link from "next/link";
import { redirect } from "next/navigation";
import { businessAccess } from "@/lib/business/server";
import { BusinessForm } from "@/components/business/forms";
import { Register } from "@/components/business/register";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";
const panel = "rounded-xl border bg-card p-5 shadow-sm space-y-4";
function Field({
  name,
  title,
  value = "",
  required = false,
  type = "text",
}: {
  name: string;
  title: string;
  value?: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <label>
      {title}
      <Input
        name={name}
        defaultValue={value}
        required={required}
        type={type}
        step={type === "number" ? "any" : undefined}
      />
    </label>
  );
}
export default async function Business() {
  const access = await businessAccess();
  if (!access) redirect("/business/login");
  const { db, org } = access;
  const standalone=(await requestTenant())?.kind==="business";
  const [profile, branches, products, stock, sales] = await Promise.all([
    db
      .from("business_profiles")
      .select("*")
      .eq("organization_id", org)
      .maybeSingle(),
    db
      .from("business_branches")
      .select("id,name,address")
      .eq("organization_id", org)
      .order("name"),
    db
      .from("business_products")
      .select("id,name,sku,barcode,category,kind,price")
      .eq("organization_id", org)
      .eq("archived", false)
      .order("name")
      .limit(1000),
    db
      .from("business_stock")
      .select("branch_id,product_id,quantity")
      .eq("organization_id", org)
      .limit(1000),
    db
      .from("business_sales")
      .select("id,total,created_at")
      .eq("organization_id", org)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  if ([profile, branches, products, stock, sales].some((r) => r.error))
    throw Error("Business workspace could not be loaded.");
  const p = profile.data;
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <header>
        <Link className="text-primary" href="/">
          CoovantaOS
        </Link>
        <h1 className="text-3xl font-bold">Business Operations</h1>
        <p>{p?.name || access.actor.organization.name}</p>
      </header>
      {p && standalone && <details className={panel}><summary>Cashier access</summary><BusinessForm action="cashier" label="Save cashier access"><label>Cashier email<Input type="email" name="email" required/></label><label>Assigned branch<select name="branch"><option value="">Revoke access</option>{branches.data?.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label></BusinessForm></details>}
      {p && (
        <>
          <section className={panel}>
            <h2 className="text-xl font-semibold">Point of sale</h2>
            <a
              className="text-primary underline"
              href="/business-terminal/index.html"
            >
              Open offline cash till
            </a>
            <Link
              className="ml-4 text-primary underline"
              href="/business/operations"
            >
              Purchasing, contacts and expenses
            </Link>
            <Link
              className="ml-4 text-primary underline"
              href="/business/reports"
            >
              Reports
            </Link>
            <Link
              className="ml-4 text-primary underline"
              href="/business/inventory"
            >
              Catalogue and inventory
            </Link>
            <Register
              branches={branches.data ?? []}
              products={products.data ?? []}
              stock={stock.data ?? []}
            />
          </section>
          <section className={panel}>
            <h2>Recent sales</h2>
            {sales.data?.length ? (
              sales.data.map((s) => (
                <Link
                  className="block underline"
                  key={s.id}
                  href={"/business/receipts/" + s.id}
                >
                  {new Date(s.created_at).toLocaleString("en-NG", {
                    timeZone: "Africa/Lagos",
                  })}{" "}
                  · ₦{s.total} · {s.id.slice(0, 8)}
                </Link>
              ))
            ) : (
              <p>Completed sales will appear here.</p>
            )}
          </section>
          <section className={panel}>
            <h2>Branches</h2>
            {branches.data?.map((b) => (
              <p key={b.id}>
                {b.name} · {b.address}
              </p>
            ))}
            <BusinessForm action="branch" label="Add branch">
              <Field name="name" title="Branch name" required />
              <Field name="address" title="Address" />
              <Field name="phone" title="Phone" />
            </BusinessForm>
          </section>
          <section className={panel}>
            <h2>Catalogue</h2>
            <BusinessForm action="product" label="Add item">
              <Field name="name" title="Item name" required />
              <Field name="sku" title="SKU" required />
              <Field name="barcode" title="Barcode" />
              <Field name="category" title="Category" />
              <Field
                name="price"
                title="Selling price (₦)"
                type="number"
                required
              />
              <label>
                Item type
                <select name="kind">
                  <option value="stock">Stock item</option>
                  <option value="service">Service</option>
                </select>
              </label>
            </BusinessForm>
          </section>
          <section className={panel}>
            <h2>Adjust stock</h2>
            <BusinessForm action="stock" label="Record movement">
              <label>
                Branch
                <select required name="branch">
                  {branches.data?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Product
                <select required name="product">
                  {products.data
                    ?.filter((x) => x.kind === "stock")
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} · {x.sku}
                      </option>
                    ))}
                </select>
              </label>
              <Field
                name="delta"
                title="Quantity change (+ or −)"
                type="number"
                required
              />
              <Field name="reason" title="Reason" required />
            </BusinessForm>
          </section>
        </>
      )}
      <section className={panel}>
        <h2>Business profile</h2>
        <BusinessForm action="profile" label="Save profile">
          <Field
            name="name"
            title="Business name"
            value={p?.name ?? access.actor.organization.name}
            required
          />
          <label>
            Business category
            <select name="category" defaultValue={p?.category}>
              {[
                "Retail",
                "Supermarket",
                "Restaurant",
                "Pharmacy",
                "Fashion",
                "Services",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <Field name="phone" title="Phone" value={p?.phone} />
          <Field name="email" title="Email" type="email" value={p?.email} />
          <Field name="address" title="Address" value={p?.address} />
          <Field name="footer" title="Receipt footer" value={p?.footer} />
        </BusinessForm>
      </section>
    </main>
  );
}
