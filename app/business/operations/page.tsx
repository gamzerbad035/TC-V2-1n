import { notFound } from "next/navigation";
import Link from "next/link";
import { BusinessForm } from "@/components/business/forms";
import { businessAccess } from "@/lib/business/server";
import { Input } from "@/components/ui/input";

function Field({
  name,
  title,
  type = "text",
  required = true,
}: {
  name: string;
  title: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label>
      {title}
      <Input
        name={name}
        type={type}
        required={required}
        step={type === "number" ? "any" : undefined}
      />
    </label>
  );
}
function Select({
  name,
  title,
  rows,
}: {
  name: string;
  title: string;
  rows: { id: string; name: string }[];
}) {
  return (
    <label>
      {title}
      <select
        className="block w-full rounded-md border p-2"
        required
        name={name}
      >
        <option value="">Select {title.toLowerCase()}</option>
        {rows.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </label>
  );
}
export default async function Operations() {
  const access = await businessAccess();
  if (!access) notFound();
  const { org, db } = access;
  const [branches, products, contacts, orders, expenses, conflicts] =
    await Promise.all([
      db
        .from("business_branches")
        .select("id,name")
        .eq("organization_id", org)
        .order("name"),
      db
        .from("business_products")
        .select("id,name")
        .eq("organization_id", org)
        .eq("kind", "stock")
        .eq("archived", false)
        .order("name"),
      db
        .from("business_contacts")
        .select("id,name,kind,phone,email")
        .eq("organization_id", org)
        .order("name"),
      db
        .from("business_orders")
        .select("id,product_id,supplier,quantity,received,unit_cost")
        .eq("organization_id", org)
        .order("created_at", { ascending: false })
        .limit(200),
      db
        .from("business_expenses")
        .select("id,incurred,description,amount,method")
        .eq("organization_id", org)
        .order("incurred", { ascending: false })
        .limit(100),
      db
        .from("business_offline_intake")
        .select("id,occurred_at,conflict")
        .eq("organization_id", org)
        .is("sale_id", null)
        .order("received_at", { ascending: false })
        .limit(100),
    ]);
  if (
    [branches, products, contacts, orders, expenses, conflicts].some(
      (r) => r.error,
    )
  )
    throw Error("Operations could not be loaded.");
  const branch = (
    <Select name="branch" title="Branch" rows={branches.data ?? []} />
  );
  const panel = "space-y-4 rounded-lg border bg-card p-5";
  const names = new Map(products.data?.map((x) => [x.id, x.name]));
  const open =
    orders.data
      ?.filter((x) => x.received < x.quantity)
      .map((x) => ({
        id: x.id,
        name:
          (names.get(x.product_id) ?? x.product_id) +
          " · " +
          (x.quantity - x.received) +
          " outstanding · " +
          x.id.slice(0, 8),
      })) ?? [];
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <Link href="/business">← Business Operations</Link>
      <h1 className="text-3xl font-bold">Purchasing and expenses</h1>
      <section className={panel}>
        <h2>Customers and suppliers</h2>
        <BusinessForm action="contact" label="Save contact">
          <Select
            name="kind"
            title="Contact type"
            rows={[
              { id: "customer", name: "Customer" },
              { id: "supplier", name: "Supplier" },
            ]}
          />
          <Field name="name" title="Name" />
          <Field name="phone" title="Phone" required={false} />
          <Field name="email" title="Email" type="email" required={false} />
          <Field name="address" title="Address" required={false} />
          <Field name="notes" title="Notes" required={false} />
        </BusinessForm>
        {contacts.data?.map((x) => (
          <p key={x.id}>
            {x.name} · {x.kind} · {x.phone} {x.email}
          </p>
        ))}
      </section>
      <section className={panel}>
        <h2>Order stock</h2>
        <BusinessForm action="order" label="Create purchase order">
          {branch}
          <Select
            name="supplier"
            title="Supplier"
            rows={contacts.data?.filter((x) => x.kind === "supplier") ?? []}
          />
          <Select name="product" title="Product" rows={products.data ?? []} />
          <Field name="quantity" title="Order quantity" type="number" />
          <Field name="cost" title="Unit cost (₦)" type="number" />
        </BusinessForm>
      </section>
      <section className={panel}>
        <h2>Receive goods</h2>
        <BusinessForm action="receive" label="Receive stock">
          <Select name="order" title="Order" rows={open} />
          <Field name="quantity" title="Delivered quantity" type="number" />
        </BusinessForm>
        {orders.data?.map((x) => (
          <p key={x.id}>
            {names.get(x.product_id)} · {x.received} of {x.quantity} received ·
            ₦{x.unit_cost} each
          </p>
        ))}
      </section>
      <section className={panel}>
        <h2>Operating expenses</h2>
        <BusinessForm action="expense" label="Record expense">
          {branch}
          <Field name="incurred" title="Expense date" type="date" />
          <Field name="category" title="Category" />
          <Field name="description" title="Description" />
          <Field name="amount" title="Amount (₦)" type="number" />
          <Select
            name="method"
            title="Payment method"
            rows={["cash", "card", "transfer"].map((v) => ({ name: v, id: v }))}
          />
        </BusinessForm>
        {expenses.data?.map((x) => (
          <p key={x.id}>
            {x.incurred} · {x.description} · ₦{x.amount} · {x.method}
          </p>
        ))}
      </section>
      <section className={panel}>
        <h2>Offline sales requiring review</h2>
        {conflicts.data?.length ? (
          conflicts.data.map((x) => (
            <p key={x.id}>
              {x.occurred_at} · {x.id} · {x.conflict}
            </p>
          ))
        ) : (
          <p>No unresolved sales.</p>
        )}
      </section>
    </main>
  );
}
