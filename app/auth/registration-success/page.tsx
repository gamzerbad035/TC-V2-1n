import Link from "next/link"
import { CheckCircle2, Clock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AuthShell } from "@/components/auth/auth-shell"

const steps = [
  "CoovantaOS admin reviews your registration",
  "You receive an email notification upon approval",
  "Log in to access your dashboard",
  "Complete your organization profile and start adding members",
]

export default function RegistrationSuccessPage() {
  return (
    <AuthShell
      title="Registration submitted"
      icon={<CheckCircle2 className="size-7" aria-hidden="true" />}
      description="Your cooperative registration has been received."
    >
      <div className="space-y-6">
        <div className="flex items-start gap-3 rounded-lg border border-border bg-accent/50 p-4">
          <Clock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">Pending approval</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Our team is reviewing your registration. You will be notified as soon as your account is approved.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-foreground">What happens next</h2>
          <ol className="mt-3 flex flex-col gap-3">
            {steps.map((step, index) => (
              <li key={step} className="flex items-start gap-3 text-sm text-muted-foreground">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <Button asChild size="lg" className="w-full">
          <Link href="/find-cooperative">Find your cooperative</Link>
        </Button>
      </div>
    </AuthShell>
  )
}
