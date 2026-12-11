import { notFound } from "next/navigation";
import { Field } from "@/components/business/field";
import Link from "next/link";
import { BusinessForm } from "@/components/business/forms";
import { businessAccess } from "@/lib/business/server";

export default async function Inventory({
  searchParams,
}: {
  searchParams: Promise<{ item?: string; q?: string; page?: string }>;
}) {
  const access = await businessAccess();
  if (!access) notFound();
  const { db, org } = access,
    query = await searchParams;
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  let list = db
    .from("business_products")
    .select("id,name,sku,variation,price", { count: "exact" })
    .eq("organization_id", org)
    .eq("archived", false)
    .order("name")
    .order("id");
  if (query.q) list = list.ilike("name", "%" + query.q + "%");
  const [products, branches] = await Promise.all([
    list.range((page - 1) * 50, page * 50 - 1),
    db
      .from("business_branches")
      .select("id,name")
      .eq("organization_id", org)
      .order("name"),
  ]);
  if (products.error || branches.error) throw Error("Inventory unavailable");
  const id =
    query.item === "new" ? undefined : (query.item ?? products.data[0]?.id);
  const detail = id
    ? await db
        .from("business_products")
        .select("*")
        .eq("organization_id", org)
        .eq("id", id)
        .eq("archived", false)
        .maybeSingle()
    : null;
  const stock = id
    ? await db
        .from("business_stock")
        .select("branch_id,quantity,average_cost")
        .eq("organization_id", org)
        .eq("product_id", id)
    : null;
  const movements = id
    ? await db
        .from("business_movements")
        .select("id,branch_id,reason,delta,created_at")
        .eq("organization_id", org)
        .eq("product_id", id)
        .order("id", { ascending: false })
        .limit(100)
    : null;
  if (detail?.error || stock?.error || movements?.error)
    throw Error("Stock ledger unavailable");
  const p = detail?.data;
  const fields = [
    ["name", "Name"],
    ["sku", "SKU"],
    ["barcode", "Barcode"],
    ["category", "Category"],
    ["family", "Variant family"],
    ["variation", "Variation (size, colour or style)"],
    ["price", "Price (₦)"],
    ["minimum", "Low-stock threshold"],
  ];
  const listOptions = branches.data.map((b) => (
    <option value={b.id} key={b.id}>
      {b.name}
    </option>
  ));
  const path = (n: number, item?: string) =>
    "/business/inventory?" +
    new URLSearchParams({
      q: query.q ?? "",
      page: String(n),
      ...(item ? { item } : {}),
    }).toString();
  return (
    <main className="mx-auto max-w-5xl space-y-5 p-6">
      <Link href="/business">← Business Operations</Link>
      <h1 className="text-2xl font-bold">Products &amp; services</h1>
      <details
        id="add-item"
        className="rounded-2xl border bg-card p-5"
        open={query.item === "new"}
      >
        <summary className="cursor-pointer font-semibold">
          Add a product or service
        </summary>{" "}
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
      </details>
      <form>
        <input
          aria-label="Find item by name"
          name="q"
          placeholder="Find item by name"
          defaultValue={query.q}
        />
        <button>Search</button>
      </form>
      <ul className="divide-y rounded-xl border bg-card px-4">
        {products.data.map((x) => (
          <li className="py-3" key={x.id}>
            <Link className="underline" href={path(page, x.id)}>
              {x.name} · {x.sku} {x.variation} · ₦{x.price}
            </Link>
          </li>
        ))}
      </ul>
      <nav className="flex gap-4">
        {page > 1 && <Link href={path(page - 1)}>Previous</Link>}
        {page * 50 < (products.count ?? 0) && (
          <Link href={path(page + 1)}>Next</Link>
        )}
      </nav>
      {p && (
        <>
          <h2 className="text-xl font-semibold">{p.name}</h2>
          <BusinessForm key={p.id} action="edit" label="Update item">
            <input type="hidden" name="product" value={p.id} />
            {fields.map(([name, title]) => (
              <label key={name}>
                {title}
                <input
                  className="block w-full rounded border p-2"
                  name={name}
                  defaultValue={p[name] ?? ""}
                  required={["name", "sku", "price", "minimum"].includes(name)}
                  type={["price", "minimum"].includes(name) ? "number" : "text"}
                  step={name === "price" ? ".01" : undefined}
                />
              </label>
            ))}
          </BusinessForm>
          {p.kind === "stock" && (
            <>
              <h3>Branch stock</h3>
              <BusinessForm action="stock" label="Adjust stock">
                <input type="hidden" name="product" value={p.id} />
                <label>
                  Branch
                  <select name="branch" required>
                    {listOptions}
                  </select>
                </label>
                <Field
                  name="delta"
                  title="Quantity change (+ or −)"
                  type="number"
                  required
                />
                <Field name="reason" title="Reason for adjustment" required />
              </BusinessForm>
              {branches.data.map((b) => {
                const level = stock?.data?.find((s) => s.branch_id === b.id);
                return (
                  <p key={b.id}>
                    {b.name} · {level?.quantity ?? 0} units ·{" "}
                    {(level?.quantity ?? 0) <= p.minimum
                      ? "Low stock"
                      : "In stock"}
                  </p>
                );
              })}
              {branches.data.length > 1 && (
                <BusinessForm action="transfer" label="Transfer stock">
                  <input type="hidden" name="product" value={p.id} />
                  <label>
                    From<select name="source">{listOptions}</select>
                  </label>
                  <label>
                    To<select name="dest">{listOptions}</select>
                  </label>
                  <label>
                    Quantity
                    <input type="number" min="1" name="quantity" required />
                  </label>
                </BusinessForm>
              )}
              <h3>Recent movements</h3>
              {movements?.data?.map((m) => (
                <p key={m.id}>
                  {m.created_at} ·{" "}
                  {branches.data.find((b) => b.id === m.branch_id)?.name} ·{" "}
                  {m.delta} · {m.reason}
                </p>
              ))}
            </>
          )}
          <details>
            <summary>Archive item</summary>
            <BusinessForm action="archive" label="Confirm archive">
              <input type="hidden" name="product" value={p.id} />
            </BusinessForm>
          </details>
        </>
      )}
    </main>
  );
}
