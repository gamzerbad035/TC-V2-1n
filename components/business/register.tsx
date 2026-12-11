"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { checkout } from "@/app/business/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Product = {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  category: string;
  kind: string;
  price: number;
};
type Stock = { branch_id: string; product_id: string; quantity: number };
type Payment = { method: string; amount: string; reference: string };
export function Register({
  branches,
  products,
  stock,
}: {
  branches: { id: string; name: string }[];
  products: Product[];
  stock: Stock[];
}) {
  const router = useRouter();
  const [branch, setBranch] = useState(branches[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [payments, setPayments] = useState<Payment[]>([
    { method: "cash", amount: "", reference: "" },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const attempt = useRef(""),
    locked = useRef(false);
  const lines = products.filter((p) => cart[p.id] > 0);
  const cents = lines.reduce(
    (n, p) => n + Math.round(Number(p.price) * 100) * cart[p.id],
    0,
  );
  const match = products.filter((p) =>
    [p.name, p.category, p.sku, p.barcode].some((v) =>
      v?.toLowerCase().includes(search.toLowerCase()),
    ),
  );
  const quantities = new Map(
    stock
      .filter((s) => s.branch_id === branch)
      .map((s) => [s.product_id, s.quantity]),
  );
  function remaining(p: Product) {
    return p.kind === "service"
      ? Infinity
      : (quantities.get(p.id) ?? 0) - (cart[p.id] ?? 0);
  }
  function add(p: Product) {
    if (remaining(p) <= 0) return;
    setCart((c) => ({ ...c, [p.id]: (c[p.id] || 0) + 1 }));
  }
  async function pay() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    attempt.current ||= crypto.randomUUID();
    try {
      const result = await checkout(
        branch,
        attempt.current,
        lines.map((p) => ({ id: p.id, quantity: cart[p.id], price: p.price })),
        payments.map((p) => ({
          ...p,
          amount:
            p.amount || (payments.length === 1 ? (cents / 100).toFixed(2) : ""),
        })),
      );
      if (result.error) {
        setError(result.error);
        return;
      }
      router.push("/business/receipts/" + attempt.current);
      setCart({});
      attempt.current = "";
    } catch {
      setError("Connection interrupted. Retry to confirm this transaction.");
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }
  if (!branches.length) return <p>Add a branch to open the register.</p>;
  return (
    <fieldset disabled={busy} className="space-y-4">
      <label>
        Branch{" "}
        <select
          value={branch}
          disabled={!!lines.length}
          onChange={(e) => setBranch(e.target.value)}
        >
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-5 md:grid-cols-[3fr_2fr]">
        <div className="rounded-2xl border bg-card p-5">
          <h2 className="mb-4 text-xl font-semibold">
            Products &amp; services
          </h2>
          <Input
            aria-label="Search catalogue or scan barcode"
            placeholder="Search name, category, SKU or scan barcode"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const p = products.find(
                  (p) => p.barcode === search || p.sku === search,
                );
                if (p) {
                  add(p);
                  setSearch("");
                }
              }
            }}
          />
          <div className="mt-3 grid max-h-[62vh] grid-cols-2 gap-3 overflow-auto">
            {!match.length && (
              <p className="col-span-2 text-muted-foreground">
                No items match this search.
              </p>
            )}
            {match.map((p) => (
              <button
                type="button"
                key={p.id}
                disabled={remaining(p) <= 0}
                onClick={() => add(p)}
                className="disabled:opacity-50 rounded-xl border bg-muted/30 p-4 text-left hover:border-primary focus-visible:ring-2"
              >
                <strong>{p.name}</strong>
                <br />₦{Number(p.price).toFixed(2)} ·{" "}
                {p.kind === "service"
                  ? "Service"
                  : (quantities.get(p.id) ?? 0) + " in stock"}
              </button>
            ))}
          </div>
        </div>
        <div className="h-fit space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
          <h2 className="text-xl font-semibold">Current sale</h2>
          {!lines.length && (
            <p className="rounded-lg bg-muted p-4 text-sm">
              Choose an item or scan its barcode to start a sale.
            </p>
          )}
          {lines.map((p) => (
            <label
              className="flex items-center justify-between gap-3"
              key={p.id}
            >
              {p.name}
              <Input
                type="number"
                min="0"
                max={
                  p.kind === "stock" ? (quantities.get(p.id) ?? 0) : undefined
                }
                className="w-20"
                value={cart[p.id]}
                onChange={(e) =>
                  setCart({
                    ...cart,
                    [p.id]: Math.min(
                      p.kind === "stock"
                        ? (quantities.get(p.id) ?? 0)
                        : Infinity,
                      Math.max(0, Math.floor(Number(e.target.value))),
                    ),
                  })
                }
              />
            </label>
          ))}
          <strong className="block border-t pt-4 text-2xl">
            Total ₦{(cents / 100).toFixed(2)}
          </strong>
          {payments.map((p, i) => (
            <div key={i} className="grid gap-2 rounded border p-2">
              <label>
                Payment method{" "}
                <select
                  value={p.method}
                  onChange={(e) =>
                    setPayments(
                      payments.map((v, j) =>
                        j === i ? { ...v, method: e.target.value } : v,
                      ),
                    )
                  }
                >
                  {["cash", "transfer", "card"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <Input
                aria-label="Payment amount"
                type="number"
                step=".01"
                placeholder={
                  payments.length === 1 ? (cents / 100).toFixed(2) : "Amount"
                }
                value={p.amount}
                onChange={(e) =>
                  setPayments(
                    payments.map((v, j) =>
                      j === i ? { ...v, amount: e.target.value } : v,
                    ),
                  )
                }
              />
              <Input
                aria-label="Payment reference"
                placeholder="Reference (optional)"
                value={p.reference}
                onChange={(e) =>
                  setPayments(
                    payments.map((v, j) =>
                      j === i ? { ...v, reference: e.target.value } : v,
                    ),
                  )
                }
              />
              {payments.length > 1 && (
                <button
                  onClick={() =>
                    setPayments(payments.filter((_, j) => j !== i))
                  }
                >
                  Remove payment
                </button>
              )}
            </div>
          ))}
          <button
            onClick={() =>
              setPayments([
                ...payments,
                { method: "cash", amount: "", reference: "" },
              ])
            }
          >
            Add split payment
          </button>
          <p className="text-sm text-muted-foreground">
            Cash, transfers and card payments are recorded manually.
          </p>
          <Button
            className="w-full"
            disabled={!lines.length || busy}
            onClick={pay}
          >
            Complete sale
          </Button>
          <p role="status">{error}</p>
        </div>
      </div>
    </fieldset>
  );
}
