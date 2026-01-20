"use client"

import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useRouter } from "next/navigation"
import { Calendar, DollarSign, TrendingUp, Package } from "lucide-react"

type Service = {
  id: string
  service_name: string
  category: string
  description: string | null
  image_url: string | null
  price: number | null
  interest_rate: number | null
  repayment_period_months: number | null
  eligibility_rules: string | null
  application_instructions: string | null
  required_documents: string[] | null
  status: string
}

type ServicesGridProps = {
  services: Service[]
  memberId: string
}

export function ServicesGrid({ services, memberId }: ServicesGridProps) {
  const router = useRouter()

  const getCategoryLabel = (category: string) => {
    const categories: Record<string, string> = {
      loan: "Loan",
      savings: "Savings",
      investment: "Investment",
      insurance: "Insurance",
      asset: "Asset",
      other: "Other",
    }
    return categories[category] || category
  }

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      loan: "bg-blue-100 text-blue-800",
      savings: "bg-green-100 text-green-800",
      investment: "bg-purple-100 text-purple-800",
      insurance: "bg-orange-100 text-orange-800",
      asset: "bg-pink-100 text-pink-800",
      other: "bg-gray-100 text-gray-800",
    }
    return colors[category] || colors.other
  }

  const handleApply = (serviceId: string) => {
    router.push(`/member/services/${serviceId}/apply`)
  }

  if (services.length === 0) {
    return (
      <Card className="p-8 text-center md:p-12">
        <Package className="mx-auto h-12 w-12 text-muted-foreground" />
        <p className="mt-4 text-sm text-muted-foreground md:text-base">No services available at this time</p>
        <p className="mt-1 text-xs text-muted-foreground">Check back later for new services from your cooperative</p>
      </Card>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 lg:grid-cols-3">
      {services.map((service) => (
        <Card key={service.id} className="overflow-hidden transition-shadow hover:shadow-lg">
          {service.image_url && (
            <div className="relative h-36 w-full overflow-hidden bg-muted md:h-48">
              <img
                src={service.image_url || "/placeholder.svg"}
                alt={service.service_name}
                className="h-full w-full object-cover transition-transform hover:scale-105"
              />
            </div>
          )}

          <div className="p-4 md:p-6">
            <div className="mb-3 md:mb-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="line-clamp-1 text-base font-semibold md:text-xl">{service.service_name}</h3>
                <Badge className={`shrink-0 text-[10px] md:text-xs ${getCategoryColor(service.category)}`}>
                  {getCategoryLabel(service.category)}
                </Badge>
              </div>
              {service.description && (
                <p className="line-clamp-2 text-xs text-muted-foreground md:text-sm">{service.description}</p>
              )}
            </div>

            <div className="mb-3 space-y-1 text-xs md:mb-4 md:space-y-2 md:text-sm">
              {service.price && (
                <div className="flex items-center justify-between">
                  <span className="flex items-center text-muted-foreground">
                    <DollarSign className="mr-1 h-3 w-3 md:h-4 md:w-4" />
                    Amount:
                  </span>
                  <span className="font-semibold">₦{service.price.toLocaleString()}</span>
                </div>
              )}
              {service.interest_rate && (
                <div className="flex items-center justify-between">
                  <span className="flex items-center text-muted-foreground">
                    <TrendingUp className="mr-1 h-3 w-3 md:h-4 md:w-4" />
                    Interest:
                  </span>
                  <span className="font-semibold">{service.interest_rate}%</span>
                </div>
              )}
              {service.repayment_period_months && (
                <div className="flex items-center justify-between">
                  <span className="flex items-center text-muted-foreground">
                    <Calendar className="mr-1 h-3 w-3 md:h-4 md:w-4" />
                    Period:
                  </span>
                  <span className="font-semibold">{service.repayment_period_months} months</span>
                </div>
              )}
            </div>

            {service.required_documents && service.required_documents.length > 0 && (
              <div className="mb-3 md:mb-4">
                <p className="mb-1 text-xs font-medium md:mb-2 md:text-sm">Required Documents:</p>
                <ul className="space-y-0.5 text-[10px] text-muted-foreground md:space-y-1 md:text-xs">
                  {service.required_documents.slice(0, 2).map((doc, index) => (
                    <li key={index} className="flex items-start">
                      <span className="mr-1 md:mr-2">•</span>
                      <span>{doc}</span>
                    </li>
                  ))}
                  {service.required_documents.length > 2 && (
                    <li className="text-primary">+{service.required_documents.length - 2} more</li>
                  )}
                </ul>
              </div>
            )}

            <Button onClick={() => handleApply(service.id)} className="w-full text-xs md:text-sm" size="sm">
              Apply Now
            </Button>
          </div>
        </Card>
      ))}
    </div>
  )
}
