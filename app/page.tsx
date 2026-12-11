import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import Link from "next/link";
import { ArrowRight, Store, UsersRound } from "lucide-react";
import { getBrowserAccount } from "@/lib/browser-account";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  // A verification outage must not crash the public home or invite a second sign-in.
  const account = await getBrowserAccount().catch(() => ({
    label: "account",
    href: "/account",
  }));
  const publicAccount = account
    ? { label: account.label, href: account.href }
    : null;
  return (
    <div className="landing-page min-h-screen w-full min-w-0 bg-background">
      <SiteHeader initialAccount={publicAccount} />
      <main className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <h1 className="max-w-4xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">
          Software for cooperatives and retail businesses
        </h1>
        <div
          id="products"
          className="mt-10 grid scroll-mt-24 gap-5 md:grid-cols-2"
        >
          {[
            {
              title: "Cooperative Management",
              icon: UsersRound,
              style: "bg-primary text-primary-foreground",
              description:
                "Give members a portal to track contributions, request loans and follow repayments.",
              features: [
                "Member accounts and savings records",
                "Loan approvals and repayment schedules",
                "Cooperative wallets and financial reports",
              ],
              href: "/cooperatives",
              action: "Explore Cooperative Management",
            },
            {
              title: "Business POS",
              icon: Store,
              style: "bg-amber-50 text-stone-900",
              description:
                "Run the till, track stock across branches and see what sold at the end of the day.",
              features: [
                "Checkout, split payments and receipts",
                "Product catalogue and stock adjustments",
                "Purchases, expenses and sales reports",
              ],
              href: "/start-business",
              action: "Set up Business POS",
            },
          ].map((product) => (
            <article
              key={product.href}
              className={`flex flex-col rounded-3xl border border-border p-7 sm:p-10 ${product.style}`}
            >
              <product.icon className="mb-8 size-9" aria-hidden="true" />
              <h2 className="text-3xl font-semibold tracking-tight">
                {product.title}
              </h2>
              <p className="mt-3 leading-relaxed">{product.description}</p>
              <ul className="my-7 flex-1 space-y-2 border-t border-current/25 pt-5">
                {product.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <Link
                href={product.href}
                className="inline-flex min-h-11 items-center gap-2 self-start font-semibold underline underline-offset-4"
              >
                {product.action}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
