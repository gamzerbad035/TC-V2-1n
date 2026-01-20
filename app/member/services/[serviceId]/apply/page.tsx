"use client"

import { useEffect, useState } from "react"
import { useRouter, useParams } from "next/navigation"
import { MemberNav } from "@/components/member/member-nav"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ArrowLeft, Loader2, CheckCircle2 } from "lucide-react"
import Link from "next/link"

export default function ApplyServicePage() {
  const router = useRouter()
  const params = useParams()
  const serviceId = params.serviceId as string

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState("")
  const [member, setMember] = useState<any>(null)
  const [organization, setOrganization] = useState<any>(null)
  const [service, setService] = useState<any>(null)
  const [notes, setNotes] = useState("")

  useEffect(() => {
    fetchData()
  }, [serviceId])

  const fetchData = async () => {
    try {
      const res = await fetch(`/api/member/services/${serviceId}`, { credentials: "include" })
      if (res.status === 401) {
        router.push("/member/login")
        return
      }
      const data = await res.json()
      setMember(data.member)
      setOrganization(data.organization)
      setService(data.service)
    } catch (error) {
      console.error("Error fetching service:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async () => {
    setError("")
    setSubmitting(true)

    try {
      const res = await fetch("/api/member/services/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          serviceId,
          notes,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to submit application")
        setSubmitting(false)
        return
      }

      setSuccess(true)
    } catch (err) {
      setError("An error occurred. Please try again.")
      setSubmitting(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-8 w-48 mb-8" />
          <Skeleton className="h-96" />
        </div>
      </div>
    )
  }

  if (!member) return null

  if (success) {
    return (
      <div className="min-h-screen bg-background">
        <MemberNav member={member} organization={organization} />
        <main className="container mx-auto px-4 py-8">
          <Card className="max-w-lg mx-auto">
            <CardContent className="pt-8 pb-8 text-center">
              <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                <CheckCircle2 className="h-8 w-8 text-green-600" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Application Submitted!</h2>
              <p className="text-muted-foreground mb-6">
                Your application for {service?.service_name} has been submitted successfully. You'll be notified once
                it's reviewed.
              </p>
              <div className="flex gap-3 justify-center">
                <Button asChild variant="outline">
                  <Link href="/member/applications">View Applications</Link>
                </Button>
                <Button asChild>
                  <Link href="/member/services">Browse Services</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <Button asChild variant="ghost" className="mb-4">
          <Link href="/member/services">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Services
          </Link>
        </Button>

        {service ? (
          <div className="max-w-2xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle>{service.service_name}</CardTitle>
                <CardDescription>{service.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {service.image_url && (
                  <div className="h-48 overflow-hidden rounded-lg">
                    <img
                      src={service.image_url || "/placeholder.svg"}
                      alt={service.service_name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  {service.price && (
                    <div className="p-3 bg-muted rounded-lg">
                      <p className="text-sm text-muted-foreground">Price</p>
                      <p className="text-lg font-semibold text-primary">{formatCurrency(service.price)}</p>
                    </div>
                  )}
                  {service.category && (
                    <div className="p-3 bg-muted rounded-lg">
                      <p className="text-sm text-muted-foreground">Category</p>
                      <p className="font-medium">{service.category}</p>
                    </div>
                  )}
                </div>

                {service.application_instructions && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-sm font-medium text-blue-800 mb-1">Application Instructions</p>
                    <p className="text-sm text-blue-700">{service.application_instructions}</p>
                  </div>
                )}

                {error && (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                <div className="space-y-2">
                  <Label htmlFor="notes">Additional Notes (Optional)</Label>
                  <Textarea
                    id="notes"
                    placeholder="Add any additional information or notes for your application..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={4}
                  />
                </div>

                <Button onClick={handleSubmit} className="w-full" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    "Submit Application"
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">Service not found</p>
              <Button asChild className="mt-4">
                <Link href="/member/services">Browse Services</Link>
              </Button>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
