import { mailboxes } from "@/lib/platform-contact";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Lock, Sparkles } from "lucide-react"
import Link from "next/link"

interface UpgradePromptProps {
  featureName: string
  description: string
  currentPlan: string
  requiredTier: "standard" | "premium"
  benefits: string[]
  inline?: boolean
}

export function UpgradePrompt({
  featureName,
  description,
  currentPlan,
  requiredTier,
  benefits,
  inline = false,
}: UpgradePromptProps) {
  const tierName = requiredTier === "standard" ? "Standard" : "Premium"
  const tierColor = requiredTier === "standard" ? "blue" : "purple"

  if (inline) {
    return (
      <div className="rounded-lg border-2 border-dashed border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50 p-6">
        <div className="flex items-start gap-4">
          <div className="rounded-full bg-amber-100 p-3">
            <Lock className="h-6 w-6 text-amber-600" />
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-lg font-semibold text-foreground">{featureName}</h3>
                <Badge variant="outline" className="bg-amber-100 text-amber-700 border-amber-300">
                  {tierName} Plan Required
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">{description}</p>
            </div>

            <div className="rounded-lg bg-white/80 p-3 space-y-1">
              {benefits.slice(0, 3).map((benefit, index) => (
                <div key={index} className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-3 w-3 text-amber-500 flex-shrink-0" />
                  <span className="text-foreground">{benefit}</span>
                </div>
              ))}
            </div>

            <Link href="/auth/cooperative/subscription">
              <Button size="sm" className="bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700">
                <Lock className="mr-2 h-4 w-4" />
                Upgrade to {tierName}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50">
      <CardHeader className="text-center">
        <div className="flex justify-center mb-4">
          <div className="rounded-full bg-amber-100 p-4 ring-4 ring-amber-100/50">
            <Lock className="h-12 w-12 text-amber-600" />
          </div>
        </div>
        <div className="flex items-center justify-center gap-2 mb-2">
          <CardTitle className="text-2xl text-amber-900">{featureName}</CardTitle>
          <Badge 
            variant="outline" 
            className={`${
              tierColor === "blue" 
                ? "bg-blue-100 text-blue-700 border-blue-300" 
                : "bg-purple-100 text-purple-700 border-purple-300"
            }`}
          >
            {tierName} Plan
          </Badge>
        </div>
        <CardDescription className="text-amber-700 text-base">{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border border-amber-200 bg-white p-4 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Current Plan:</span>
            <span className="font-semibold">{currentPlan}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Feature Access:</span>
            <span className="font-medium text-red-600">Locked</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Upgrade Required:</span>
            <span className={`font-semibold ${tierColor === "blue" ? "text-blue-600" : "text-purple-600"}`}>
              {tierName} Plan
            </span>
          </div>
        </div>

        <div className={`rounded-lg border-2 ${
          tierColor === "blue" 
            ? "border-blue-200 bg-blue-50" 
            : "border-purple-200 bg-purple-50"
        } p-4`}>
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className={`h-5 w-5 ${tierColor === "blue" ? "text-blue-600" : "text-purple-600"}`} />
            <h4 className={`font-semibold ${tierColor === "blue" ? "text-blue-800" : "text-purple-800"}`}>
              Unlock with {tierName} Plan
            </h4>
          </div>
          <ul className={`space-y-2 ${tierColor === "blue" ? "text-blue-700" : "text-purple-700"}`}>
            {benefits.map((benefit, index) => (
              <li key={index} className="flex items-start gap-2 text-sm">
                <Sparkles className={`h-4 w-4 mt-0.5 flex-shrink-0 ${
                  tierColor === "blue" ? "text-blue-500" : "text-purple-500"
                }`} />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex gap-3">
          <Link href="/auth/cooperative/subscription" className="flex-1">
            <Button className={`w-full bg-gradient-to-r ${
              tierColor === "blue" 
                ? "from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700" 
                : "from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
            }`}>
              <Sparkles className="mr-2 h-4 w-4" />
              Upgrade to {tierName}
            </Button>
          </Link>
          <Link href="/auth/cooperative" className="flex-1">
            <Button variant="outline" className="w-full">
              Back to Dashboard
            </Button>
          </Link>
        </div>

        <p className="text-xs text-center text-muted-foreground">
          Questions about upgrading? Contact <a href={`mailto:${mailboxes.enquiry.email}`} className="font-semibold hover:underline">{mailboxes.enquiry.email}</a>
        </p>
      </CardContent>
    </Card>
  )
}
