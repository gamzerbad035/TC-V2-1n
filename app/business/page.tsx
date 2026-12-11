import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ShoppingBasket,
  Package,
  BarChart3,
  Settings,
  ClipboardList,
  ArrowUpRight,
} from "lucide-react";
import { businessAccess } from "@/lib/business/server";

export const dynamic = "force-dynamic";
export default async function Business() {
  const access = await businessAccess();
  if (!access) redirect("/business/login");
  const { db, org } = access;
  const [profile, branches, products, sales] = await Promise.all([
    db
      .from("business_profiles")
      .select("name")
      .eq("organization_id", org)
      .maybeSingle(),
    db
      .from("business_branches")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", org),
    db
      .from("business_products")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", org)
      .eq("archived", false),
    db
      .from("business_sales")
      .select("id,total,created_at")
      .eq("organization_id", org)
      .order("created_at", { ascending: false })
      .limit(6),
  ]);
  if ([profile, branches, products, sales].some((r) => r.error))
    throw Error("Workspace unavailable.");
  const tasks = [
    {
      name: "Products & services",
      info: (products.count ?? 0) + " catalogue items",
      url: "/business/inventory",
      icon: Package,
    },
    {
      name: "Purchasing & expenses",
      info: "Suppliers, purchases and costs",
      url: "/business/operations",
      icon: ClipboardList,
    },
    {
      name: "Sales reports",
      info: "Revenue, refunds and profit",
      url: "/business/reports",
      icon: BarChart3,
    },
    {
      name: "Workspace settings",
      info: (branches.count ?? 0) + " branches · Profile and team",
      url: "/business/settings",
      icon: Settings,
    },
  ];
  const first = !profile.data
    ? ["Complete business profile", "/business/settings"]
    : !branches.count
      ? ["Add your first branch", "/business/settings"]
      : !products.count
        ? ["Add your first product or service", "/business/inventory?item=new"]
        : null;
  return (
    <main className="mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-teal-950 p-7 text-white sm:p-10">
        <div>
          <p className="text-sm text-teal-200">Business overview</p>
          <h1 className="mt-2 text-3xl font-semibold">
            {profile.data?.name || access.actor.organization.name}
          </h1>
        </div>
        <Link
          className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-teal-950"
          href={first?.[1] ?? "/business/register"}
        >
          <ShoppingBasket size={20} />
          {first?.[0] ?? "Open sales register"}
        </Link>
      </header>
      <nav
        aria-label="Workspace tools"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {tasks.map((t) => (
          <Link
            key={t.url}
            href={t.url}
            className="rounded-2xl border bg-card p-5 transition hover:border-teal-600"
          >
            <t.icon className="mb-5 text-teal-700" />
            <span className="block font-semibold">{t.name}</span>
            <span className="text-sm text-muted-foreground">{t.info}</span>
          </Link>
        ))}
      </nav>
      <section className="rounded-2xl border bg-card p-6">
        <h2 className="mb-4 text-xl font-semibold">Recent sales</h2>
        {sales.data?.length ? (
          sales.data.map((s) => (
            <Link
              key={s.id}
              href={"/business/receipts/" + s.id}
              className="flex items-center gap-3 border-t py-4"
            >
              <span className="flex-1">
                Receipt {s.id.slice(0, 8)}
                <small className="block text-muted-foreground">
                  {new Date(s.created_at).toLocaleString("en-NG", {
                    timeZone: "Africa/Lagos",
                  })}
                </small>
              </span>
              <strong>₦{Number(s.total).toLocaleString("en-NG")}</strong>
              <ArrowUpRight size={16} />
            </Link>
          ))
        ) : (
          <p className="text-muted-foreground">
            Your first completed sale will appear here with its receipt.
          </p>
        )}
      </section>
    </main>
  );
}
