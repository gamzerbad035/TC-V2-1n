"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { OwnerNav } from "@/components/owner/owner-nav"
import { ApprovalsTable } from "@/components/owner/approvals-table"
import type { User } from "@supabase/supabase-js"
import type { Organization } from "@/lib/types"

export default function ApprovalsPage() {
  const [user, setUser] = useState<User | null>(null)
  const [pendingOrgs, setPendingOrgs] = useState<Organization[]>([])
  const [recentlyProcessed, setRecentlyProcessed] = useState<Organization[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const loadData = async () => {
      const supabase = createClient()

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push("/auth/login")
        return
      }

      // Check if user is super admin
      const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).maybeSingle()

      if (!superAdmin) {
        router.push("/auth/login")
        return
      }

      setUser(user)

      // Get pending organizations (status='pending' means awaiting admin approval)
      const { data: pending } = await supabase
        .from("organizations")
        .select("*")
        .eq("status", "pending")
        .order("created_at", { ascending: false })

      // Get recently processed (approved or rejected)
      const { data: processed } = await supabase
        .from("organizations")
        .select("*")
        .in("status", ["approved", "active", "rejected"])
        .order("updated_at", { ascending: false })
        .limit(10)

      setPendingOrgs(pending || [])
      setRecentlyProcessed(processed || [])
      setIsLoading(false)
    }

    loadData()
  }, [router])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  if (!user) return null

  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Cooperative Approvals</h1>
          <p className="text-muted-foreground">Review and approve pending cooperative registrations</p>
        </div>

        <div className="space-y-6">
          {/* Pending Approvals */}
          <Card>
            <CardHeader>
              <CardTitle>Pending Approvals ({pendingOrgs.length})</CardTitle>
              <CardDescription>
                Cooperatives awaiting your review (need to approve before they can login)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ApprovalsTable organizations={pendingOrgs} status="pending" />
            </CardContent>
          </Card>

          {/* Recently Processed */}
          <Card>
            <CardHeader>
              <CardTitle>Recently Processed</CardTitle>
              <CardDescription>Latest approval decisions</CardDescription>
            </CardHeader>
            <CardContent>
              <ApprovalsTable organizations={recentlyProcessed} status="processed" />
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
