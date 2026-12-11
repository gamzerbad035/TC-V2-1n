import { notFound } from "next/navigation";
import Link from "next/link";
import { businessAccess,cashierAccess } from "@/lib/business/server";
import { BusinessForm } from "@/components/business/forms";
import { PrintReceipt } from "@/components/business/print";

export default async function Receipt({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const owner=await businessAccess();
  const cashier=owner?null:await cashierAccess();
  const access=owner??cashier;
  if (!access) notFound();
  const { db, org } = access;
  const [sale, items, payments, refunds] = await Promise.all([
    db
      .from("business_sales")
      .select("id,total,created_at,receipt_header,cashier,branch_id")
      .eq("organization_id", org)
      .eq("id", id)
      .maybeSingle(),
    db
      .from("business_sale_items")
      .select("product_id,name,price,quantity")
      .eq("organization_id", org)
      .eq("sale_id", id),
    db
      .from("business_payments")
      .select("position,method,amount,reference")
      .eq("organization_id", org)
      .eq("sale_id", id)
      .order("position"),
    db
      .from("business_refunds")
      .select("id,amount,quantity,reason,method")
      .eq("organization_id", org)
      .eq("sale_id", id),
  ]);
  if ([sale, items, payments, refunds].some((r) => r.error))
    throw Error("Receipt unavailable");
  if (!sale.data || (cashier && (sale.data.branch_id!==cashier.branch || sale.data.cashier!==cashier.actor.userId))) notFound();
  const header = sale.data.receipt_header;
  return (
    <main
      id="business-receipt"
      className="mx-auto max-w-lg space-y-3 bg-white p-6 text-black"
    >
      <nav>
        <Link href="/business/register">Start another sale</Link>
      </nav>
      <h1 className="text-2xl font-bold">{header.name}</h1>
      <p>
        {header.branch}
        <br />
        {header.address}
        <br />
        {header.phone} {header.email}
      </p>
      <p className="break-all">
        Receipt {id}
        <br />
        {new Date(sale.data.created_at).toLocaleString("en-NG", {
          timeZone: header.timezone,
        })}
        <br />
        Cashier {sale.data.cashier}
      </p>
      {items.data?.map((x) => (
        <p key={x.product_id}>
          {x.name}
          <br />
          {x.quantity} × ₦{Number(x.price).toFixed(2)}
        </p>
      ))}
      <strong>Total ₦{Number(sale.data.total).toFixed(2)}</strong>
      {payments.data?.map((x) => (
        <p key={x.position}>
          {x.method} · ₦{Number(x.amount).toFixed(2)} · recorded manually{" "}
          {x.reference}
        </p>
      ))}
      <p>{header.footer}</p>
      {refunds.data?.map((r) => (
        <p key={r.id}>
          Refund · ₦{r.amount} · {r.method} · {r.reason}
        </p>
      ))}
      <PrintReceipt />
      {owner&&<details className="print:hidden">
        <summary>Record a refund</summary>
        <BusinessForm action="refund" label="Record refund">
          <input type="hidden" name="sale" value={id} />
          <label>
            Item
            <select name="product">
              {items.data?.map((x) => (
                <option key={x.product_id} value={x.product_id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Quantity
            <input type="number" name="quantity" min="1" required />
          </label>
          <label>
            Reason
            <input name="reason" required />
          </label>
          <label>
            Refund method
            <select name="method">
              {["cash", "transfer", "card"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" name="restock" /> Return goods to stock
          </label>
        </BusinessForm>
      </details>}
    </main>
  );
}
