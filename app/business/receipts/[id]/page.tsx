import { notFound } from "next/navigation";
import Link from "next/link";
import { businessAccess } from "@/lib/business/server";
import { PrintReceipt } from "@/components/business/print";

export default async function Receipt({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const access = await businessAccess();
  if (!access) notFound();
  const { db, org } = access;
  const [sale, items, payments] = await Promise.all([
    db
      .from("business_sales")
      .select("id,total,created_at,receipt_header,cashier")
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
  ]);
  if ([sale, items, payments].some((r) => r.error))
    throw Error("Receipt unavailable");
  if (!sale.data) notFound();
  const header = sale.data.receipt_header;
  return (
    <main
      id="business-receipt"
      className="mx-auto max-w-lg space-y-3 bg-white p-6 text-black"
    >
      <nav>
        <Link href="/business">Back to register</Link>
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
      <PrintReceipt />
    </main>
  );
}
