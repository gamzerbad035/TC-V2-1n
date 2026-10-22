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
  const [formData, setFormData] = useState({
    requestedAmount: "",
    purpose: "",
    additionalNotes: "",
  })

  useEffect(() => {
    fetchData()
  }, [serviceId])

  const fetchData = async () => {
    setError("")
    try {
      const res = await fetch(`/api/member/services/${serviceId}`, { credentials: "include" })
      if (res.status === 401) {
        router.push("/member/login")
        return
      }
      const data = await res.json()
      if (!res.ok || !data.member || !data.organization || !data.service) throw Error(data.error || "Service unavailable")
      setMember(data.member)
      setOrganization(data.organization)
      setService(data.service)
    } catch (error) {
      setError(error instanceof Error ? error.message : "This service could not be loaded.")
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async () => {
    if (submitting || !service) return
    setError("")

    // Validate required fields
    if (service?.min_amount || service?.max_amount) {
      if (!formData.requestedAmount) {
        setError("Please enter the requested amount")
        return
      }
      const amount = Number(formData.requestedAmount)
      if (!Number.isFinite(amount) || amount <= 0) {
        setError("Please enter a valid amount")
        return
      }
    }

    setSubmitting(true)

    try {
      const payload: any = {
        serviceId,
        notes: formData.additionalNotes,
      }

      // Add optional fields if they have values
      if (formData.requestedAmount) {
        payload.requestedAmount = Number(formData.requestedAmount)
      }
      if (formData.purpose) {
        payload.purpose = formData.purpose
      }
      if (formData.additionalNotes) {
        payload.additionalNotes = formData.additionalNotes
      }

      const res = await fetch("/api/member/services/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to submit application")
        setSubmitting(false)
        return
      }

      setSuccess(true)
    } catch (err: any) {
      setError(err.message || "An error occurred. Please try again.")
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

  if (!member || !service) return <main role="alert" className="mx-auto max-w-md p-8"><h1 className="text-xl font-semibold">Service unavailable</h1><p className="mt-3">{error || "This offer may no longer be active."}</p><Button className="mt-4" onClick={fetchData}>Retry</Button><p className="mt-4"><Link href="/member/services" className="underline">Back to cooperative offers</Link></p></main>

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

                {/* Show amount field if service has min/max amount */}
                {(service.min_amount || service.max_amount) && (
                  <div className="space-y-2">
                    <Label htmlFor="requestedAmount">
                      Requested Amount (₦) {service.min_amount || service.max_amount ? "*" : ""}
                    </Label>
                    <input
                      id="requestedAmount"
                      type="number"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      placeholder="Enter amount"
                      value={formData.requestedAmount}
                      onChange={(e) => setFormData({ ...formData, requestedAmount: e.target.value })}
                      min={service.min_amount || 0}
                      max={service.max_amount || undefined}
                    />
                    {service.min_amount && service.max_amount && (
                      <p className="text-xs text-muted-foreground">
                        Amount must be between ₦{service.min_amount.toLocaleString()} and ₦
                        {service.max_amount.toLocaleString()}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="purpose">Purpose</Label>
                  <Textarea
                    id="purpose"
                    placeholder="Briefly describe the purpose of this application..."
                    value={formData.purpose}
                    onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="additionalNotes">Additional Notes (Optional)</Label>
                  <Textarea
                    id="additionalNotes"
                    placeholder="Add any additional information or notes for your application..."
                    value={formData.additionalNotes}
                    onChange={(e) => setFormData({ ...formData, additionalNotes: e.target.value })}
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
