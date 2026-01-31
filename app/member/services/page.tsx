"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { MemberNav } from "@/components/member/member-nav"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Package, ArrowRight, AlertTriangle } from "lucide-react"

export default function MemberServicesPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [member, setMember] = useState<any>(null)
  const [organization, setOrganization] = useState<any>(null)
  const [services, setServices] = useState<any[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    console.log("[v0] Fetching services...")
    setError(null)
    
    try {
      const res = await fetch("/api/member/services", { credentials: "include" })
      if (res.status === 401) {
        router.push("/member/login")
        return
      }
      const data = await res.json()
      
      console.log("[v0] Services data:", { 
        memberFound: !!data.member, 
        servicesCount: data.services?.length || 0,
        error: data.error 
      })
      
      if (data.error) {
        throw new Error(data.error)
      }
      
      setMember(data.member)
      setOrganization(data.organization)
      setServices(data.services || [])
    } catch (error: any) {
      console.error("[v0] Error fetching services:", error)
      const errorMsg = error?.message || "Failed to load services"
      setError(errorMsg)
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0)
  }

  const hasBankDetails = member?.bank_account_number && member?.bank_account_name && member?.bank_code

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-8 w-48 mb-8" />
          <div className="grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-48" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!member) return null

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground md:text-3xl">Services</h1>
          <p className="text-sm text-muted-foreground">Browse and apply for available cooperative services</p>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Error Loading Services</AlertTitle>
            <AlertDescription className="flex items-center justify-between">
              <span>{error}</span>
              <Button size="sm" variant="outline" className="ml-4" onClick={() => fetchData()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!hasBankDetails && !error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Bank Details Required</AlertTitle>
            <AlertDescription className="flex items-center justify-between">
              <span>Please add your bank account details to apply for services.</span>
              <Button asChild size="sm" variant="outline" className="ml-4 bg-transparent">
                <Link href="/member/profile">Update Profile</Link>
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {services.length > 0 ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <Card key={service.id} className="hover:shadow-md transition-shadow">
                {service.image_url && (
                  <div className="h-40 overflow-hidden rounded-t-lg">
                    <img
                      src={service.image_url || "/placeholder.svg"}
                      alt={service.service_name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <CardTitle className="text-lg">{service.service_name}</CardTitle>
                    <Badge variant="outline">{service.category}</Badge>
                  </div>
                  <CardDescription className="line-clamp-2">{service.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  {service.price && (
                    <p className="text-lg font-semibold text-primary mb-3">{formatCurrency(service.price)}</p>
                  )}
                  {hasBankDetails ? (
                    <Button asChild className="w-full">
                      <Link href={`/member/services/${service.id}/apply`}>
                        Apply Now
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild variant="outline" className="w-full bg-transparent">
                      <Link href="/member/profile">
                        <AlertTriangle className="mr-2 h-4 w-4" />
                        Add Bank Details First
                      </Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium">No services available</h3>
              <p className="text-sm text-muted-foreground">
                Check back later for available services from your cooperative
              </p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
