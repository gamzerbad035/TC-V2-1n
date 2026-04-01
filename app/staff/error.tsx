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

export default function StaffError({ error, reset }: ErrorProps) {
  useEffect(() => {
    console.error("Staff portal error:", error)
  }, [error])

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="rounded-full bg-blue-100 p-4">
              <AlertTriangle className="h-8 w-8 text-blue-600" />
            </div>
          </div>
          <CardTitle className="text-xl text-foreground">Staff Portal Error</CardTitle>
          <CardDescription className="text-muted-foreground">
            There was a problem loading the staff portal. Your session may have expired or there was a temporary issue.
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
              <Link href="/staff/login">
                <LogIn className="h-4 w-4 mr-2" />
                Staff Login
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
