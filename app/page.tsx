import { CtaBanner } from "@/components/landing/cta-banner"
import { Faq } from "@/components/landing/faq"
import { Features } from "@/components/landing/features"
import { FocusStats } from "@/components/landing/focus-stats"
import { Hero } from "@/components/landing/hero"
import { HowItWorks } from "@/components/landing/how-it-works"
import { Pricing } from "@/components/landing/pricing"
import { SiteFooter } from "@/components/landing/site-footer"
import { SiteHeader } from "@/components/landing/site-header"
import { Testimonials } from "@/components/landing/testimonials"

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <Hero />
        <FocusStats />
        <HowItWorks />
        <Features />
        <Testimonials />
        <Pricing />
        <Faq />
        <CtaBanner />
      </main>
      <SiteFooter />
    </div>
  )
}
