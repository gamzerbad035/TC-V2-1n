import { Newsletter } from "@/components/landing/newsletter";
import { Promotions } from "@/components/marketing/offers";
import { CtaBanner } from "@/components/landing/cta-banner";
import { Faq } from "@/components/landing/faq";
import { Features } from "@/components/landing/features";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Pricing } from "@/components/landing/pricing";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { getBrowserAccount } from "@/lib/browser-account";

export const metadata = {
  title: "CoovantaOS | Cooperative management software for Nigeria",
  description:
    "Manage member records, savings, contributions, loans and reports for your Nigerian cooperative. Compare plans or start a free trial.",
};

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
    <div className="landing-page overflow-x-clip min-h-screen w-full min-w-0 bg-white">
      <SiteHeader home initialAccount={publicAccount} />
      <main>
        <Promotions />
        <Hero accountUrl={account?.href} />
        <Features />
        <HowItWorks />
        <Pricing accountUrl={account?.href} />
        <Faq />
        <CtaBanner accountUrl={account?.href} />
        <Newsletter />
      </main>
      <SiteFooter />
    </div>
  );
}
