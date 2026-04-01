"use client"

import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertTriangle, RefreshCw, LogIn } from "lucide-react"
import Link from "next/link"

interface ErrorProps {
  error: Error & { digest?: string }
  reset: () => void
}

export default function MemberError({ error, reset }: ErrorProps) {
  useEffect(() => {
    console.error("Member portal error:", error)
  }, [error])

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="rounded-full bg-emerald-100 p-4">
              <AlertTriangle className="h-8 w-8 text-emerald-600" />
            </div>
          </div>
          <CardTitle className="text-xl text-foreground">Member Portal Error</CardTitle>
          <CardDescription className="text-muted-foreground">
            There was a problem loading the member portal. Please try again or log in again if the issue persists.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {process.env.NODE_ENV === "development" && error.message && (
            <div className="rounded-lg bg-muted p-3">
              <p className="text-xs font-mono text-muted-foreground break-all">
                {error.message}
              </p>
            </div>
          )}
          
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={reset} className="flex-1">
              <RefreshCw className="h-4 w-4 mr-2" />
              Try Again
            </Button>
            <Button variant="outline" asChild className="flex-1">
              <Link href="/member/login">
                <LogIn className="h-4 w-4 mr-2" />
                Member Login
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
