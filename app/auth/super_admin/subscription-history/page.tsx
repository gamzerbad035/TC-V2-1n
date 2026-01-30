import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { OwnerNav } from "@/components/owner/owner-nav"
import { Badge } from "@/components/ui/badge"
import { Calendar, ArrowUpCircle, ArrowDownCircle, RefreshCw, Plus, Ban } from "lucide-react"

export default async function SubscriptionHistoryPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  // Check if user is super admin
  const { data: superAdmin } = await supabase
    .from("super_admins")
    .select("*")
    .eq("user_id", user.id)
    .single()

  if (!superAdmin) redirect("/auth/login")

  // Get subscription change history with organization details
  const { data: history } = await supabase
    .from("subscription_change_history")
    .select(`
      *,
      organizations!inner(name, cooperative_id)
    `)
    .order("created_at", { ascending: false })
    .limit(100)

  const getChangeIcon = (changeType: string) => {
    switch (changeType) {
      case "upgrade":
        return <ArrowUpCircle className="h-4 w-4 text-green-600" />
      case "downgrade":
        return <ArrowDownCircle className="h-4 w-4 text-orange-600" />
      case "renewal":
        return <RefreshCw className="h-4 w-4 text-blue-600" />
      case "extension":
        return <Plus className="h-4 w-4 text-purple-600" />
      case "cancellation":
        return <Ban className="h-4 w-4 text-red-600" />
      default:
        return <RefreshCw className="h-4 w-4 text-gray-600" />
    }
  }

  const getChangeBadge = (changeType: string) => {
    switch (changeType) {
      case "upgrade":
        return <Badge className="bg-green-500">Upgrade</Badge>
      case "downgrade":
        return <Badge className="bg-orange-500">Downgrade</Badge>
      case "renewal":
        return <Badge className="bg-blue-500">Renewal</Badge>
      case "extension":
        return <Badge className="bg-purple-500">Extension</Badge>
      case "cancellation":
        return <Badge variant="destructive">Cancellation</Badge>
      default:
        return <Badge variant="secondary">{changeType}</Badge>
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Subscription History</h1>
          <p className="text-muted-foreground">Track all subscription changes across cooperatives</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recent Changes</CardTitle>
            <CardDescription>Last 100 subscription changes</CardDescription>
          </CardHeader>
          <CardContent>
            {!history || history.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                No subscription changes recorded yet
              </div>
            ) : (
              <div className="space-y-4">
                {history.map((record: {
                  id: string
                  organizations: { name: string; cooperative_id: string }
                  change_type: string
                  old_plan: string | null
                  new_plan: string
                  amount: number | null
                  payment_method: string | null
                  payment_reference: string | null
                  status: string
                  notes: string | null
                  created_at: string
                  processed_at: string | null
                  new_end_date: string | null
                }) => (
                  <div 
                    key={record.id} 
                    className="rounded-lg border p-4 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="mt-1">
                          {getChangeIcon(record.change_type)}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">{record.organizations?.name}</span>
                            {getChangeBadge(record.change_type)}
                            <Badge variant={record.status === "completed" ? "default" : "secondary"}>
                              {record.status}
                            </Badge>
                          </div>
                          <div className="text-sm text-muted-foreground">
                            <code className="bg-muted px-1 rounded text-xs">
                              {record.organizations?.cooperative_id}
                            </code>
                          </div>
                          <div className="text-sm">
                            {record.old_plan && (
                              <span className="text-muted-foreground">
                                {record.old_plan.replace("_", " ")}
                              </span>
                            )}
                            {record.old_plan && (
                              <span className="mx-2 text-muted-foreground">→</span>
                            )}
                            <span className="font-medium">
                              {record.new_plan.replace("_", " ")}
                            </span>
                          </div>
                          {record.amount && (
                            <div className="text-sm text-green-600 font-semibold">
                              ₦{record.amount.toLocaleString()}
                            </div>
                          )}
                          {record.payment_reference && (
                            <div className="text-xs text-muted-foreground">
                              Ref: {record.payment_reference}
                            </div>
                          )}
                          {record.notes && (
                            <div className="text-xs text-muted-foreground italic">
                              {record.notes}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-right text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(record.created_at).toLocaleDateString()}
                        </div>
                        <div className="text-xs">
                          {new Date(record.created_at).toLocaleTimeString()}
                        </div>
                        {record.new_end_date && (
                          <div className="text-xs mt-1">
                            Expires: {new Date(record.new_end_date).toLocaleDateString()}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
