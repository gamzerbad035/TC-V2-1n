"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Clock, CheckCircle2, XCircle, AlertCircle } from "lucide-react"

type Application = {
  id: string
  requested_amount: number
  purpose: string
  status: string
  admin_notes: string | null
  created_at: string
  reviewed_at: string | null
  cooperative_services: {
    service_name: string
    service_type: string
  }
}

type ApplicationsListProps = {
  applications: Application[]
}

export function ApplicationsList({ applications }: ApplicationsListProps) {
  const getStatusIcon = (status: string) => {
    switch (status) {
      case "pending":
        return <Clock className="w-4 h-4" />
      case "approved":
        return <CheckCircle2 className="w-4 h-4" />
      case "rejected":
        return <XCircle className="w-4 h-4" />
      case "processing":
        return <AlertCircle className="w-4 h-4" />
      default:
        return null
    }
  }

  const getStatusVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
    switch (status) {
      case "pending":
        return "secondary"
      case "approved":
        return "default"
      case "rejected":
        return "destructive"
      case "processing":
        return "outline"
      default:
        return "secondary"
    }
  }

  if (applications.length === 0) {
    return (
      <Card className="p-12 text-center">
        <p className="text-muted-foreground">No applications yet</p>
        <p className="text-sm text-muted-foreground mt-2">Browse services to get started</p>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {applications.map((app) => (
        <Card key={app.id}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">{app.cooperative_services.service_name}</CardTitle>
                <p className="text-sm text-muted-foreground capitalize">{app.cooperative_services.service_type}</p>
              </div>
              <Badge variant={getStatusVariant(app.status)} className="flex items-center gap-1">
                {getStatusIcon(app.status)}
                {app.status}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Requested Amount</p>
                <p className="font-semibold">₦{app.requested_amount.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Applied On</p>
                <p className="font-semibold">{new Date(app.created_at).toLocaleDateString()}</p>
              </div>
              <div className="md:col-span-2">
                <p className="text-sm text-muted-foreground">Purpose</p>
                <p className="text-sm">{app.purpose}</p>
              </div>
              {app.admin_notes && (
                <div className="md:col-span-2">
                  <p className="text-sm text-muted-foreground">Admin Notes</p>
                  <p className="text-sm">{app.admin_notes}</p>
                </div>
              )}
              {app.reviewed_at && (
                <div>
                  <p className="text-sm text-muted-foreground">Reviewed On</p>
                  <p className="font-semibold">{new Date(app.reviewed_at).toLocaleDateString()}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
