import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { AlertCircle } from "lucide-react"
import Link from "next/link"

export default function SubscriptionExpiredPage() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-muted/50 p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex justify-center">
            <AlertCircle className="h-16 w-16 text-destructive" />
          </div>
          <CardTitle className="text-center text-2xl">Subscription Expired</CardTitle>
          <CardDescription className="text-center">Your cooperative subscription has expired</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-center">
            <p className="text-sm text-foreground">
              To continue using TrustCoop, please renew your subscription. Contact your organization administrator or
              TrustCoop support.
            </p>
          </div>

          <div className="space-y-3">
            <Link href="/auth/cooperative/subscription" className="block">
              <Button className="w-full">Renew Subscription</Button>
            </Link>
            <Link href="/auth/login" className="block">
              <Button variant="outline" className="w-full bg-transparent">
                Back to Login
              </Button>
            </Link>
          </div>

          <p className="text-center text-xs text-muted-foreground">
            Need help? Contact TrustCoop support at support@trustcoopapp.com
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
