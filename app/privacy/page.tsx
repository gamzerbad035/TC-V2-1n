import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Shield, ArrowLeft } from "lucide-react"

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-3">
            <Image src="/trustcoop-logo.png" alt="TrustCoop Logo" width={150} height={40} />
          </Link>
          <nav className="flex items-center gap-4">
            <Link href="/auth/login">
              <Button variant="ghost">Login</Button>
            </Link>
            <Link href="/auth/register-org">
              <Button className="bg-[#000080] hover:bg-[#000066]">Get Started</Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-muted/50 py-12">
        <div className="container mx-auto px-4">
          <Link
            href="/"
            className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-[#000080]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-[#000080]/10 p-3">
              <Shield className="h-8 w-8 text-[#000080]" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-foreground lg:text-4xl">Privacy Policy</h1>
              <p className="mt-1 text-muted-foreground">Last Updated: 05 January 2025</p>
            </div>
          </div>
        </div>
      </section>

      {/* Content - Updated all Coopeasy references to TrustCoop */}
      <section className="container mx-auto px-4 py-12">
        <Card className="mx-auto max-w-4xl">
          <CardContent className="prose prose-neutral dark:prose-invert max-w-none p-8">
            <h2 className="text-xl font-semibold text-foreground">1. Introduction</h2>
            <p className="text-muted-foreground">
              TrustCoop respects your privacy and is committed to protecting your personal data. This Privacy Policy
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

            <h2 className="mt-8 text-xl font-semibold text-foreground">8. Cookies and Tracking</h2>
            <p className="text-muted-foreground">TrustCoop may use cookies and similar technologies to:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Maintain sessions</li>
              <li>Improve user experience</li>
              <li>Analyze usage patterns</li>
            </ul>
            <p className="text-muted-foreground">You can manage cookies through your browser settings.</p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">9. Third-Party Links</h2>
            <p className="text-muted-foreground">
              The Platform may contain links to third-party services. We are not responsible for their privacy
              practices.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">10. Children's Privacy</h2>
            <p className="text-muted-foreground">
              TrustCoop is not intended for individuals under 18. We do not knowingly collect data from minors.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">11. Changes to This Policy</h2>
            <p className="text-muted-foreground">
              We may update this Privacy Policy periodically. Changes will be posted on the Platform.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">12. TrustCoop Statutory Compliance</h2>
            <p className="text-muted-foreground">
              TrustCoop is engineered to be the digital custodian for Nigerian Cooperative Societies, ensuring that
              automation strengthens rather than bypasses statutory requirements.
            </p>
            <p className="text-muted-foreground">
              Our system is built to satisfy the following legal frameworks:
            </p>

            <h3 className="mt-4 text-lg font-medium text-foreground">
              Nigerian Cooperative Societies Act (Cap N98, LFN 2004)
            </h3>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>
                <strong>Admissibility of Digital Records (Section 9):</strong> TrustCoop maintains high-integrity
                transaction logs. Under Section 9(1) of the Act, digital entries "regularly kept in the course of
                business" are admissible as prima facie evidence in legal proceedings.
              </li>
              <li>
                <strong>Audit Readiness (Section 36):</strong> The system generates automated financial statements
                (Income & Expenditure, Balance Sheets) in formats that satisfy the statutory annual audit requirements
                mandated by the Director of Cooperatives.
              </li>
              <li>
                <strong>Membership Integrity (Section 8):</strong> Our automated Register of Members satisfies the
                legal requirement to maintain accurate dates of entry and cessation of membership for every individual.
              </li>
              <li>
                <strong>Bye-Law Enforcement (Section 11):</strong> TrustCoop's core logic including interest rates,
                loan ceilings, and contribution frequencies is customizable to mirror the specific Registered Bye-laws
                of each society.
              </li>
            </ul>

            <h3 className="mt-4 text-lg font-medium text-foreground">Nigeria Data Protection Act (NDPA) 2023</h3>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>
                <strong>Data Sovereignty:</strong> As an automated processor, TrustCoop adheres to the Data
                Minimization and Security principles of the NDPA. We ensure that sensitive financial data is encrypted
                and only processed on a lawful basis (performance of the cooperative contract).
              </li>
              <li>
                <strong>Compliance Audits:</strong> TrustCoop supports the annual Data Protection Compliance Audit
                (DPCA) required for organizations processing significant volumes of personal data in Nigeria.
              </li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">13. Security Standards</h2>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Session Timeout: Auto-logout after inactivity (15-30 minutes)</li>
              <li>Email Verification: Required before full access (Implementation pending)</li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">14. Contact Us</h2>
            <p className="text-muted-foreground">For privacy-related concerns or requests:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Email: support@trustcoopapp.com</li>
              <li>Phone: +234 706 059 6914</li>
              <li>Address: No 1 Ogunsiji Close, S & P Estate, Ikeja, Lagos</li>
              <li>Platform: TrustCoop</li>
            </ul>
          </CardContent>
        </Card>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-12">
        <div className="container mx-auto px-4">
          <div className="grid gap-8 md:grid-cols-4">
            <div>
              <Image src="/trustcoop-logo.png" alt="TrustCoop Logo" width={120} height={32} />
              <p className="mt-4 text-sm text-muted-foreground">
                Digital cooperative management for Nigerian staff multipurpose cooperative societies.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Quick Links</h3>
              <ul className="mt-4 space-y-2 text-sm">
                <li>
                  <Link href="/" className="text-muted-foreground hover:text-[#000080]">
                    Home
                  </Link>
                </li>
                <li>
                  <Link href="/auth/register-org" className="text-muted-foreground hover:text-[#000080]">
                    Get Started
                  </Link>
                </li>
                <li>
                  <Link href="/auth/login" className="text-muted-foreground hover:text-[#000080]">
                    Login
                  </Link>
                </li>
                <li>
                  <Link href="/member" className="text-muted-foreground hover:text-[#000080]">
                    Member Portal
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Legal</h3>
              <ul className="mt-4 space-y-2 text-sm">
                <li>
                  <Link href="/terms" className="text-muted-foreground hover:text-[#000080]">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="text-muted-foreground hover:text-[#000080]">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="text-muted-foreground hover:text-[#000080]">
                    Contact Us
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Contact</h3>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                <li>support@trustcoopapp.com</li>
                <li>+234 706 059 6914</li>
                <li>No 1 Ogunsiji Close</li>
                <li>S & P Estate, Ikeja, Lagos</li>
              </ul>
            </div>
          </div>
          <div className="mt-8 border-t border-border pt-8 text-center text-sm text-muted-foreground">
            <p>© 2025 TrustCoop. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
