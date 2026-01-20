import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { FileText, ArrowLeft } from "lucide-react"

export default function TermsPage() {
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
              <FileText className="h-8 w-8 text-[#000080]" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-foreground lg:text-4xl">Terms of Service</h1>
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
              Welcome to TrustCoop ("Platform", "we", "our", "us"). TrustCoop is a digital platform designed to help
              cooperatives manage members, savings, loans, and related administrative activities.
            </p>
            <p className="text-muted-foreground">
              By accessing or using TrustCoop, you agree to be bound by these Terms of Service ("Terms"). If you do not
              agree, you must not use the Platform.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">2. Eligibility</h2>
            <p className="text-muted-foreground">You must:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Be at least 18 years old, or the legal age in your jurisdiction.</li>
              <li>
                Have the authority to act on behalf of a cooperative if registering as a cooperative administrator or
                staff.
              </li>
              <li>Provide accurate and complete information during registration.</li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">3. Account Types</h2>
            <p className="text-muted-foreground">TrustCoop supports multiple account roles, including:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Cooperative Administrators</li>
              <li>Cooperative Staff</li>
              <li>Cooperative Members</li>
            </ul>
            <p className="text-muted-foreground">
              Each role has different access rights. You are responsible for all activities conducted under your
              account.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">4. Account Security</h2>
            <p className="text-muted-foreground">You agree to:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Keep your login credentials confidential.</li>
              <li>Notify us immediately of any unauthorized access or security breach.</li>
              <li>Accept responsibility for all actions taken through your account.</li>
            </ul>
            <p className="text-muted-foreground">
              TrustCoop is not liable for losses caused by compromised accounts due to user negligence.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">5. Use of the Platform</h2>
            <p className="text-muted-foreground">You agree not to:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Use the Platform for unlawful, fraudulent, or harmful activities.</li>
              <li>Attempt to gain unauthorized access to systems or data.</li>
              <li>Interfere with or disrupt the Platform's operation.</li>
              <li>Upload malicious code, viruses, or harmful content.</li>
            </ul>
            <p className="text-muted-foreground">
              We reserve the right to suspend or terminate accounts that violate these Terms.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">6. Cooperative Operations</h2>
            <p className="text-muted-foreground">TrustCoop provides technology infrastructure only. We:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Do not control cooperative decisions.</li>
              <li>Do not guarantee loan approvals, repayments, or financial outcomes.</li>
              <li>Are not a bank or licensed financial institution unless otherwise stated.</li>
            </ul>
            <p className="text-muted-foreground">
              All financial agreements remain between cooperatives and their members.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">7. Payments and Transactions</h2>
            <p className="text-muted-foreground">Where payment services are integrated:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Transaction processing may involve third-party providers.</li>
              <li>Fees, if any, will be disclosed before processing.</li>
              <li>We are not responsible for third-party service failures.</li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">8. Data Accuracy</h2>
            <p className="text-muted-foreground">
              You are responsible for ensuring that all information uploaded (member data, loan records, savings, etc.)
              is accurate and lawful.
            </p>
            <p className="text-muted-foreground">
              TrustCoop is not liable for errors resulting from incorrect data provided by users.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">9. Intellectual Property</h2>
            <p className="text-muted-foreground">
              All content, software, logos, and designs on TrustCoop are owned by or licensed to us.
            </p>
            <p className="text-muted-foreground">You may not:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>
                Copy, modify, distribute, or reverse-engineer any part of the Platform without written permission.
              </li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">10. Termination</h2>
            <p className="text-muted-foreground">We may suspend or terminate access:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>If you violate these Terms</li>
              <li>For security, legal, or operational reasons</li>
            </ul>
            <p className="text-muted-foreground">You may stop using the Platform at any time.</p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">11. Disclaimer of Warranties</h2>
            <p className="text-muted-foreground">
              TrustCoop is provided "as is" and "as available." We do not guarantee uninterrupted or error-free service.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">12. Limitation of Liability</h2>
            <p className="text-muted-foreground">To the maximum extent permitted by law:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>TrustCoop shall not be liable for indirect, incidental, or consequential damages.</li>
              <li>Our total liability shall not exceed the fees paid (if any) in the last 12 months.</li>
            </ul>

            <h2 className="mt-8 text-xl font-semibold text-foreground">13. Changes to Terms</h2>
            <p className="text-muted-foreground">
              We may update these Terms from time to time. Continued use of the Platform constitutes acceptance of
              updated Terms.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">14. Governing Law</h2>
            <p className="text-muted-foreground">
              These Terms shall be governed by the laws of the Federal Republic of Nigeria, unless otherwise required by
              applicable law.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">15. Contact</h2>
            <p className="text-muted-foreground">For questions regarding these Terms:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>Email: support@trustcoopapp.com</li>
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
                <li>Lagos, Nigeria</li>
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
