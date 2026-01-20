"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Plus } from "lucide-react"
import { ServiceDialog } from "./service-dialog"
import { useToast } from "@/hooks/use-toast"

type Service = {
  id: string
  service_name: string
  service_type: string
  description: string | null
  requirements: string[] | null
  interest_rate: number | null
  max_amount: number | null
  min_amount: number | null
  duration_months: number | null
  processing_fee: number | null
  status: string
  requires_approval: boolean
  auto_approve_limit: number | null
  created_at: string
}

type ServicesManagerProps = {
  organizationId: string
  initialServices: Service[]
}

export function ServicesManager({ organizationId, initialServices }: ServicesManagerProps) {
  const [services, setServices] = useState<Service[]>(initialServices)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const { toast } = useToast()

  const handleCreateService = () => {
    setEditingService(null)
    setIsDialogOpen(true)
  }

  const handleEditService = (service: Service) => {
    setEditingService(service)
    setIsDialogOpen(true)
  }

  const handleSaveService = async (serviceData: any) => {
    try {
      const response = await fetch("/api/cooperative/services", {
        method: editingService ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          serviceId: editingService?.id,
          ...serviceData,
        }),
      })

      if (!response.ok) {
        throw new Error("Failed to save service")
      }

      const result = await response.json()

      if (editingService) {
        setServices(services.map((s) => (s.id === editingService.id ? result.service : s)))
        toast({ title: "Success", description: "Service updated successfully" })
      } else {
        setServices([result.service, ...services])
        toast({ title: "Success", description: "Service created successfully" })
      }

      setIsDialogOpen(false)
    } catch (error) {
      console.error("[v0] Error saving service:", error)
      toast({
        title: "Error",
        description: "Failed to save service",
        variant: "destructive",
      })
    }
  }

  const handleToggleStatus = async (service: Service) => {
    try {
      const newStatus = service.status === "active" ? "inactive" : "active"
      const response = await fetch("/api/cooperative/services", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          serviceId: service.id,
          status: newStatus,
        }),
      })

      if (!response.ok) {
        throw new Error("Failed to update status")
      }

      setServices(services.map((s) => (s.id === service.id ? { ...s, status: newStatus } : s)))
      toast({
        title: "Success",
        description: `Service ${newStatus === "active" ? "activated" : "deactivated"}`,
      })
    } catch (error) {
      console.error("[v0] Error toggling status:", error)
      toast({
        title: "Error",
        description: "Failed to update service status",
        variant: "destructive",
      })
    }
  }

  const getServiceTypeLabel = (type: string) => {
    const types: Record<string, string> = {
      loan: "Loan",
      savings: "Savings",
      investment: "Investment",
      insurance: "Insurance",
      other: "Other",
    }
    return types[type] || type
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold">Available Services</h2>
          <p className="text-sm text-muted-foreground">
            {services.length} {services.length === 1 ? "service" : "services"} configured
          </p>
        </div>
        <Button onClick={handleCreateService}>
          <Plus className="w-4 h-4 mr-2" />
          Add Service
        </Button>
      </div>

      {services.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="text-muted-foreground mb-4">No services created yet</p>
          <Button onClick={handleCreateService} variant="outline">
            <Plus className="w-4 h-4 mr-2" />
            Create Your First Service
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {services.map((service) => (
            <Card key={service.id} className="p-6 hover:shadow-lg transition-shadow">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h3 className="font-semibold text-lg">{service.service_name}</h3>
                  <Badge variant="outline" className="mt-1">
                    {getServiceTypeLabel(service.service_type)}
                  </Badge>
                </div>
                <Badge variant={service.status === "active" ? "default" : "secondary"}>{service.status}</Badge>
              </div>

              {service.description && <p className="text-sm text-muted-foreground mb-4">{service.description}</p>}

              <div className="space-y-2 text-sm mb-4">
                {service.service_type === "loan" && (
                  <>
                    {service.interest_rate && <div>Interest Rate: {service.interest_rate}%</div>}
                    {service.max_amount && <div>Max Amount: ₦{service.max_amount.toLocaleString()}</div>}
                    {service.duration_months && <div>Duration: {service.duration_months} months</div>}
                  </>
                )}
                {service.processing_fee && <div>Processing Fee: ₦{service.processing_fee.toLocaleString()}</div>}
                {service.requires_approval && <div className="text-orange-600">Requires Approval</div>}
              </div>

              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => handleEditService(service)} className="flex-1">
                  Edit
                </Button>
                <Button
                  variant={service.status === "active" ? "secondary" : "default"}
                  size="sm"
                  onClick={() => handleToggleStatus(service)}
                  className="flex-1"
                >
                  {service.status === "active" ? "Deactivate" : "Activate"}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ServiceDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onSave={handleSaveService}
        service={editingService}
        organizationId={organizationId}
      />
    </div>
  )
}
