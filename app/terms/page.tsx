import Link from "next/link"
import { SiteHeader } from "@/components/landing/site-header"
import { SiteFooter } from "@/components/landing/site-footer"
import { Card, CardContent } from "@/components/ui/card"
import { FileText, ArrowLeft } from "lucide-react"

export default function TermsPage() {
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
              <FileText className="size-7" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium uppercase tracking-wider text-primary">Legal</p>
              <h1 className="mt-1 text-balance text-3xl font-semibold tracking-tight text-foreground lg:text-4xl">Terms of Service</h1>
              <p className="mt-3 max-w-xl text-pretty leading-relaxed text-muted-foreground">The rules that apply when your cooperative uses the CoovantaOS platform.</p>
              <p className="mt-3 text-sm text-muted-foreground">Last updated: 05 January 2025</p>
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
              Welcome to CoovantaOS ("Platform", "we", "our", "us"). CoovantaOS is a digital platform designed to help
              cooperatives manage members, savings, loans, and related administrative activities.
            </p>
            <p className="text-muted-foreground">
              By accessing or using CoovantaOS, you agree to be bound by these Terms of Service ("Terms"). If you do not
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
            <p className="text-muted-foreground">CoovantaOS supports multiple account roles, including:</p>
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
              CoovantaOS is not liable for losses caused by compromised accounts due to user negligence.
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
            <p className="text-muted-foreground">CoovantaOS provides technology infrastructure only. We:</p>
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
              CoovantaOS is not liable for errors resulting from incorrect data provided by users.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">9. Intellectual Property</h2>
            <p className="text-muted-foreground">
              All content, software, logos, and designs on CoovantaOS are owned by or licensed to us.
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
              CoovantaOS is provided "as is" and "as available." We do not guarantee uninterrupted or error-free service.
            </p>

            <h2 className="mt-8 text-xl font-semibold text-foreground">12. Limitation of Liability</h2>
            <p className="text-muted-foreground">To the maximum extent permitted by law:</p>
            <ul className="list-disc space-y-2 pl-6 text-muted-foreground">
              <li>CoovantaOS shall not be liable for indirect, incidental, or consequential damages.</li>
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
              <li>Email: info@coovantaos.com.ng</li>
              <li>Platform: CoovantaOS</li>
            </ul>
          </CardContent>
        </Card>
      </section>

      <SiteFooter />
    </div>
  )
}
