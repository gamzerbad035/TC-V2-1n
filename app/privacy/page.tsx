import { PlatformContact } from "@/components/landing/platform-contact"
import Link from "next/link"
import { SiteHeader } from "@/components/landing/site-header"
import { SiteFooter } from "@/components/landing/site-footer"
import { Card, CardContent } from "@/components/ui/card"
import { Shield, ArrowLeft } from "lucide-react"

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <section className="border-b border-border bg-accent/40">
        <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to home
          </Link>
          <div className="flex items-start gap-5">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Shield className="size-7" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium uppercase tracking-wider text-primary">Legal</p>
              <h1 className="mt-1 text-balance text-3xl font-semibold tracking-tight text-foreground lg:text-4xl">Privacy Policy</h1>
              <p className="mt-3 max-w-xl text-pretty leading-relaxed text-muted-foreground">How CoovantaOS collects, uses and protects your cooperative's data.</p>
              <p className="mt-3 text-sm text-muted-foreground">Last updated: 17 December 2026</p>
            </div>
          </div>
        </div>
      </section>

      {/* Content - Updated all Coopeasy references to CoovantaOS */}
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <Card className="shadow-sm">
          <CardContent className="prose prose-neutral dark:prose-invert max-w-none p-6 sm:p-10">
            <h2 className="text-xl font-semibold text-foreground">1. Introduction</h2>
            <p className="text-muted-foreground">
              CoovantaOS respects your privacy and is committed to protecting your personal data. This Privacy Policy
              explains how we collect, use, store, and protect information when you use our Platform.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">2. Information We Collect</h2>
            <p className="text-muted-foreground">We may collect the following:</p>

            <h3 className="mt-4 text-lg font-medium text-foreground">a. Personal Information</h3>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Full name</li>
              <li>Email address</li>
              <li>Phone number</li>
              <li>Identification details (where required)</li>
              <li>Login credentials</li>
            </ul>

            <h3 className="mt-4 text-lg font-medium text-foreground">b. Cooperative & Financial Data</h3>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Registration details and, for CAC applicants, a registration or incorporation certificate. Limited companies also provide a CAC Status Report and Memorandum and Articles of Association. We store these files privately so authorised platform administrators can check them against the CAC register. We log document downloads.</li>
              <li>Membership records</li>
              <li>Savings contributions</li>
              <li>Loan applications and repayment history</li>
              <li>Transaction references</li>
            </ul>

            <h3 className="mt-4 text-lg font-medium text-foreground">c. Technical Information</h3>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>IP address</li>
              <li>Device and browser type</li>
              <li>Log files and usage data</li>
            </ul>

            <h3 className="mt-4 text-lg font-medium text-foreground">d. Newsletters and enquiries</h3>
            <p className="text-muted-foreground">We use your email address to confirm your request and reply to enquiries. We send newsletters and product updates only when you opt in. You can unsubscribe using the link in any issue. This does not affect account, security or billing emails.</p>

            <h3 className="mt-4 text-lg font-medium text-foreground">e. WhatsApp support</h3>
            <p className="text-muted-foreground">
              When you message us on WhatsApp, Meta delivers your messages to CoovantaOS. We store your WhatsApp
              identifier, available profile name, message text and delivery information so our support team can respond.
              Automated replies can answer common questions. Send AGENT to request a person or STOP to pause replies.
              Send START to resume. Please keep passwords, verification codes and sensitive financial details out of chat.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">3. How We Use Your Information</h2>
            <p className="text-muted-foreground">We use data to:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Create and manage accounts</li>
              <li>Provide cooperative management services</li>
              <li>Process transactions</li>
              <li>Improve platform performance</li>
              <li>Communicate updates and support messages</li>
              <li>Comply with legal obligations</li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">4. Data Sharing</h2>
            <p className="text-muted-foreground">We do not sell your data.</p>
            <p className="text-muted-foreground">We may share information:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>With cooperative administrators (for members)</li>
              <li>With trusted third-party service providers (e.g., payment processors)</li>
              <li>When required by law or regulatory authorities</li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">5. Data Security</h2>
            <p className="text-muted-foreground">
              We implement reasonable technical and organizational measures to protect data, including:
            </p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Encryption</li>
              <li>Secure authentication</li>
              <li>Access control</li>
            </ul>
            <p className="text-muted-foreground">
              However, no system is 100% secure, and we cannot guarantee absolute security.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">6. Data Retention</h2>
            <p className="text-muted-foreground">We retain data only for as long as necessary to:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Provide services</li>
              <li>Meet legal and regulatory requirements</li>
              <li>Resolve disputes</li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">7. Your Rights</h2>
            <p className="text-muted-foreground">Depending on applicable law, you may have the right to:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Access your personal data</li>
              <li>Correct inaccurate information</li>
              <li>Request deletion of your data</li>
              <li>Withdraw consent where applicable</li>
            </ul>
            <p className="text-muted-foreground">Requests can be made via our official contact channels.</p>

            <h2 id="cookies" className="mt-8 scroll-mt-24 text-xl font-semibold text-foreground">8. Cookies and website analytics</h2>
            <p className="text-muted-foreground">
              Essential cookies keep you signed in and help protect your account. We also use browser storage for features such as registration and sign-in feedback. Blocking these cookies or clearing site data may interrupt your session.
            </p>
            <p className="mt-3 text-muted-foreground">
              If you allow analytics, we use Vercel Web Analytics to count visits to our home, contact, terms and privacy pages. We exclude registration, sign-in, payments and private portals. We remove URL query parameters and fragments from these page views.
            </p>
            <p className="mt-3 text-muted-foreground">
              We save your choice in a cookie on this site for 180 days. Select <strong>Cookie settings</strong> in the footer to change it or withdraw permission at any time. You can also clear the cookie in your browser.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">9. Third-Party Links</h2>
            <p className="text-muted-foreground">
              The Platform may contain links to third-party services. We are not responsible for their privacy
              practices.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">10. Children's Privacy</h2>
            <p className="text-muted-foreground">
              CoovantaOS is not intended for individuals under 18. We do not knowingly collect data from minors.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">11. CoovantaOS Statutory Compliance Statement</h2>
            <p className="text-muted-foreground">
              CoovantaOS is engineered to be the digital custodian for Nigerian Cooperative Societies, ensuring that
              automation strengthens rather than bypasses statutory requirements. Our system is built to satisfy the
              following legal frameworks:
            </p>

            <h3 className="mt-4 text-lg font-medium text-foreground">Nigerian Cooperative Societies Act (Cap N98, LFN 2004)</h3>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>
                <strong>Admissibility of Digital Records (Section 9):</strong> CoovantaOS maintains high-integrity
                transaction logs. Under Section 9(1) of the Act, digital entries "regularly kept in the course of
                business" are admissible as prima facie evidence in legal proceedings.
              </li>
              <li>
                <strong>Audit Readiness (Section 36):</strong> The system generates automated financial statements
                (Income & Expenditure, Balance Sheets) in formats that satisfy the statutory annual audit requirements
                mandated by the Director of Cooperatives.
              </li>
              <li>
                <strong>Membership Integrity (Section 8):</strong> Our automated Register of Members satisfies the legal
                requirement to maintain accurate dates of entry and cessation of membership for every individual.
              </li>
              <li>
                <strong>Bye-Law Enforcement (Section 11):</strong> CoovantaOS's core logic including interest rates, loan
                ceilings, and contribution frequencies is customizable to mirror the specific Registered Bye-laws of each
                society.
              </li>
            </ul>

            <h3 className="mt-4 text-lg font-medium text-foreground">Nigeria Data Protection Act (NDPA) 2023</h3>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>
                <strong>Data Sovereignty:</strong> As an automated processor, CoovantaOS adheres to the Data Minimization
                and Security principles of the NDPA. We ensure that sensitive financial data is encrypted and only
                processed on a lawful basis (performance of the cooperative contract).
              </li>
              <li>
                <strong>Compliance Audits:</strong> CoovantaOS supports the annual Data Protection Compliance Audit (DPCA)
                required for organizations processing significant volumes of personal data in Nigeria.
              </li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">12. Changes to This Policy</h2>
            <p className="text-muted-foreground">
              We may update this Privacy Policy periodically. Changes will be posted on the Platform.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">13. Contact Us</h2>
            <p className="text-muted-foreground">For privacy-related concerns or requests:</p>
            <PlatformContact />
          </CardContent>
        </Card>
      </section>

      <SiteFooter />
    </div>
  )
}
