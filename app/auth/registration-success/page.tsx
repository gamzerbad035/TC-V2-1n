import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CheckCircle2, Clock } from "lucide-react"
import Link from "next/link"

export default function RegistrationSuccessPage() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-muted/50 p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex justify-center">
            <CheckCircle2 className="h-16 w-16 text-primary" />
          </div>
          <CardTitle className="text-center text-2xl">Registration Submitted!</CardTitle>
          <CardDescription className="text-center">Your cooperative registration has been received</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-lg border border-border bg-muted/50 p-4">
            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-primary" />
              <div className="flex-1 space-y-1">
                <p className="text-sm font-medium text-foreground">Pending Approval</p>
                <p className="text-sm text-muted-foreground">
                  Your cooperative registration is currently under review by our TrustCoop admin team. You will receive
                  a notification once your account is approved.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <h4 className="font-medium text-foreground">What Happens Next:</h4>
            <ol className="ml-4 list-decimal space-y-1 text-muted-foreground">
              <li>TrustCoop admin reviews your registration</li>
              <li>You'll receive an email notification upon approval</li>
              <li>Once approved, login to access your dashboard</li>
              <li>Complete your organization profile and start adding members</li>
            </ol>
          </div>

          <Link href="/auth/login" className="block">
            <Button className="w-full">Go to Login</Button>
          </Link>

          <p className="text-center text-xs text-muted-foreground">
            Questions? Contact our support team for assistance
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
