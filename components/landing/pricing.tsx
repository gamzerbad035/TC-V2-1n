import { OfferPrice } from "@/components/marketing/offers";
import Link from "@/components/shared/navigation-link";
import { Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

interface Plan {
  name: string;
  members: string;
  features: string[];
  cta: string;
  href: string;
  featured?: boolean;
}

const plans: Plan[] = [
  {
    name: "Basic",
    members: "Up to 100 members",
    features: [
      "Member registration & management",
      "Basic savings tracking",
      "Loan records and repayment tracking",
      "Shares, contributions and basic accounting",
      "Monthly financial summary",
      "1 admin user",
      "Email support",
    ],
    cta: "Get Started",
    href: "/auth/register-org?plan=basic_monthly",
  },
  {
    name: "Standard",
    members: "Up to 500 members",
    features: [
      "All Basic features",
      "Unlimited savings programmes and loan policies",
      "Online loans, identity checks and guarantors",
      "Payroll, welfare, dividends and AGMs",
      "500 member SMS units per month",
      "Advanced reporting & analytics",
      "Up to 5 admin users",
      "Priority email & phone support",
    ],
    cta: "Get Started",
    href: "/auth/register-org?plan=standard_monthly",
    featured: true,
  },
  {
    name: "Premium",
    members: "Unlimited members",
    features: [
      "All Standard features",
      "Unlimited member SMS",
      "Unlimited admin users",
      "Multi-branch management",
      "Custom branding & API access",
      "Dedicated account manager",
    ],
    cta: "Get Started",
    href: "/auth/register-org?plan=premium_monthly",
  },
];

type Cell = boolean | string | React.ReactElement;

const comparison: { feature: string; values: [Cell, Cell, Cell] }[] = [
  {
    feature: "Price (monthly)",
    values: [
      <OfferPrice key="basic" plan="basic_monthly" />,
      <OfferPrice key="standard" plan="standard_monthly" />,
      <OfferPrice key="premium" plan="premium_monthly" />,
    ],
  },
  {
    feature: "Price (annual)",
    values: [
      <OfferPrice key="basic" plan="basic_annual" />,
      <OfferPrice key="standard" plan="standard_annual" />,
      <OfferPrice key="premium" plan="premium_annual" />,
    ],
  },
  { feature: "Members", values: ["Up to 100", "Up to 500", "Unlimited"] },
  { feature: "Admin users", values: ["1", "5", "Unlimited"] },
  { feature: "Member management", values: [true, true, true] },
  { feature: "Savings tracking", values: ["Basic", "Full", "Full"] },
  { feature: "Loan records and repayments", values: [true, true, true] },
  { feature: "Share capital and contributions", values: [true, true, true] },
  {
    feature: "Online applications and guarantees",
    values: [false, true, true],
  },
  {
    feature: "Loan offers and repayment mandates",
    values: [false, true, true],
  },
  { feature: "Payroll, welfare and dividends", values: [false, true, true] },
  { feature: "AGM voting", values: [false, true, true] },
  { feature: "Member SMS units", values: [false, "500/month", "Unlimited"] },
  { feature: "Reporting", values: ["Basic", "Advanced", "Custom"] },
  { feature: "Role-based access", values: [false, true, true] },
  { feature: "Audit trail", values: [false, true, "Advanced"] },
  {
    feature: "Support",
    values: ["Email", "Email + Phone", "Dedicated Manager"],
  },
  { feature: "Training", values: [false, false, true] },
  { feature: "API access", values: [false, false, true] },
  { feature: "Custom branding", values: [false, false, true] },
];

function ComparisonCell({ value }: { value: Cell }) {
  if (value === true) {
    return (
      <>
        <Check className="mx-auto size-5 text-primary" aria-hidden="true" />
        <span className="sr-only">Included</span>
      </>
    );
  }
  if (value === false) {
    return (
      <>
        <Minus
          className="mx-auto size-5 text-muted-foreground/50"
          aria-hidden="true"
        />
        <span className="sr-only">Not included</span>
      </>
    );
  }
  return <>{value}</>;
}

export function Pricing({ accountUrl }: { accountUrl?: string } = {}) {
  return (
    <section id="pricing" className="scroll-mt-24 py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Pricing"
          title="Choose a plan for your cooperative"
          description="Compare member limits, staff access and reporting tools. Choose monthly or annual billing when you register."
        />

        <div className="mt-8 flex flex-col items-start justify-between gap-5 rounded-2xl border border-blue-100 bg-[#f2f8ff] p-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-lg font-semibold text-[#062363]">
              Start with a 7-day free trial
            </p>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Try membership, savings and loan tracking with up to 10 members
              and one administrator.
            </p>
          </div>
          <Button
            asChild
            variant="outline"
            className="shrink-0 border-blue-200 bg-white text-primary"
          >
            <Link href={accountUrl || "/auth/register-org?plan=trial"}>
              {accountUrl ? "Open account" : "Choose free trial"}
            </Link>
          </Button>
        </div>
        <div className="mt-14 grid items-stretch gap-6 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={cn(
                "relative flex flex-col rounded-2xl border p-5 sm:p-8",
                plan.featured
                  ? "border-primary bg-primary text-primary-foreground shadow-lg lg:-my-4 lg:py-12"
                  : "border-border bg-background shadow-sm",
              )}
            >
              {plan.featured ? (
                <span className="absolute top-0 left-1/2 w-max -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-[#062363] px-4 py-1.5 text-xs font-semibold text-white">
                  For growing teams
                </span>
              ) : null}

              <h3 className="text-xl font-semibold">{plan.name}</h3>
              <p className="mt-4 flex flex-wrap items-baseline gap-1">
                <span className="text-3xl sm:text-4xl font-semibold tracking-tight">
                  <OfferPrice plan={plan.name.toLowerCase() + "_monthly"} />
                </span>
                <span
                  className={cn(
                    "text-base",
                    plan.featured
                      ? "text-primary-foreground/70"
                      : "text-muted-foreground",
                  )}
                >
                  /month
                </span>
              </p>
              <p
                className={cn(
                  "mt-1 text-sm",
                  plan.featured
                    ? "text-primary-foreground/70"
                    : "text-muted-foreground",
                )}
              >
                {plan.members}
              </p>

              <ul className="mt-8 flex flex-1 flex-col gap-3 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check
                      className={cn(
                        "mt-0.5 size-4 shrink-0",
                        plan.featured ? "text-brand-gold" : "text-primary",
                      )}
                      aria-hidden="true"
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                asChild
                size="lg"
                variant={plan.featured ? "default" : "outline"}
                className={cn(
                  "mt-8 h-12 w-full text-base",
                  plan.featured &&
                    "bg-brand-gold text-brand-gold-foreground hover:bg-brand-gold/90",
                )}
              >
                <Link href={accountUrl || plan.href}>
                  {accountUrl ? "Open account" : plan.cta}
                </Link>
              </Button>
              <p
                className={cn(
                  "mt-4 text-center text-xs",
                  plan.featured
                    ? "text-primary-foreground/70"
                    : "text-muted-foreground",
                )}
              >
                Annual ·{" "}
                <OfferPrice plan={plan.name.toLowerCase() + "_annual"} />
              </p>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-6 rounded-2xl border border-border bg-accent/40 p-7 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-xl font-semibold">Need more features?</h3>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Discuss custom integrations, data migration, tailored reports or
              implementation support beyond the published plans. Scope and
              pricing are agreed separately.
            </p>
          </div>
          <Button asChild variant="outline" size="lg" className="shrink-0">
            <Link href="/contact#custom-solutions">Contact sales</Link>
          </Button>
        </div>

        <div className="mt-20">
          <h3 className="text-center text-2xl font-semibold tracking-tight text-foreground">
            Detailed plan comparison
          </h3>
          <div className="relative mt-8 w-full min-w-0 overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <caption className="sr-only">
                Comparison of Basic, Standard and Premium plans
              </caption>
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th
                    scope="col"
                    className="p-4 text-left font-semibold text-foreground"
                  >
                    Feature
                  </th>
                  <th
                    scope="col"
                    className="p-4 text-center font-semibold text-foreground"
                  >
                    Basic
                  </th>
                  <th
                    scope="col"
                    className="bg-primary/5 p-4 text-center font-semibold text-foreground"
                  >
                    Standard
                    <span className="ml-2 inline-block rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                      Popular
                    </span>
                  </th>
                  <th
                    scope="col"
                    className="p-4 text-center font-semibold text-foreground"
                  >
                    Premium
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {comparison.map((row) => (
                  <tr
                    key={row.feature}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <th
                      scope="row"
                      className="p-4 text-left font-medium text-foreground"
                    >
                      {row.feature}
                    </th>
                    <td className="p-4 text-center text-muted-foreground">
                      <ComparisonCell value={row.values[0]} />
                    </td>
                    <td className="bg-primary/5 p-4 text-center font-medium text-foreground">
                      <ComparisonCell value={row.values[1]} />
                    </td>
                    <td className="p-4 text-center text-muted-foreground">
                      <ComparisonCell value={row.values[2]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
