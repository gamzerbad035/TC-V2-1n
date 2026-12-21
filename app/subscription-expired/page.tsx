import Link from "@/components/shared/portal-link"
import { CalendarX2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AuthShell } from "@/components/auth/auth-shell"

export default function SubscriptionExpiredPage() {
  return (
    <AuthShell
      title="Subscription expired"
      icon={<CalendarX2 className="size-7" aria-hidden="true" />}
      iconClassName="bg-destructive/10 text-destructive"
      description="Your cooperative's subscription has expired. Renew to continue using CoovantaOS."
    >
      <div className="space-y-6">
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-center text-sm leading-relaxed text-foreground">
          Contact your organization administrator or CoovantaOS support if you need help renewing.
        </p>

        <div className="space-y-3">
          <Button asChild size="lg" className="w-full">
            <Link href="/auth/cooperative/subscription">Renew subscription</Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="w-full">
            <Link href="/auth/login">Back to login</Link>
          </Button>
        </div>
      </div>
    </AuthShell>
  )
}
