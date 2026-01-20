"use client"

import type { Organization } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar, Mail, Phone, Pause, Play, Ban, Copy, Users, Briefcase } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useState } from "react"
import { useRouter } from "next/navigation"

interface OrganizationsListProps {
  organizations: Organization[]
}

export function OrganizationsList({ organizations }: OrganizationsListProps) {
  const [loading, setLoading] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [copiedType, setCopiedType] = useState<string | null>(null)
  const router = useRouter()

  const copyLink = (cooperativeId: string, orgId: string, type: "member" | "staff" | "id") => {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"
    let textToCopy = ""

    if (type === "member") {
      textToCopy = `${siteUrl}/member/login`
    } else if (type === "staff") {
      textToCopy = `${siteUrl}/staff/login`
    } else {
      textToCopy = cooperativeId
    }

    navigator.clipboard.writeText(textToCopy)
    setCopiedId(orgId)
    setCopiedType(type)
    setTimeout(() => {
      setCopiedId(null)
      setCopiedType(null)
    }, 2000)
  }

  const handlePause = async (orgId: string, currentStatus: string) => {
    if (!confirm(`Are you sure you want to ${currentStatus === "paused" ? "resume" : "pause"} this cooperative?`)) {
      return
    }

    setLoading(orgId)
    const supabase = createClient()

    try {
      const newStatus = currentStatus === "paused" ? "active" : "paused"
      const { error } = await supabase
        .from("organizations")
        .update({
          status: newStatus,
        })
        .eq("id", orgId)

      if (error) throw error

      router.refresh()
    } catch (error) {
      console.error("Error updating organization:", error)
      alert("Failed to update organization status")
    } finally {
      setLoading(null)
    }
  }

  const handleSuspend = async (orgId: string, currentStatus: string) => {
    if (currentStatus === "suspended") {
      if (!confirm("Are you sure you want to reactivate this cooperative?")) return
    } else {
      if (!confirm("Are you sure you want to suspend this cooperative? This is a serious action.")) return
    }

    setLoading(orgId)
    const supabase = createClient()

    try {
      const newStatus = currentStatus === "suspended" ? "active" : "suspended"
      const { error } = await supabase
        .from("organizations")
        .update({
          status: newStatus,
        })
        .eq("id", orgId)

      if (error) throw error

      router.refresh()
    } catch (error) {
      console.error("Error updating organization:", error)
      alert("Failed to update organization status")
    } finally {
      setLoading(null)
    }
  }

  if (organizations.length === 0) {
    return <p className="text-center text-sm text-muted-foreground">No organizations registered yet</p>
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"

  return (
    <div className="space-y-4">
      {organizations.map((org) => {
        const memberLoginUrl = `${siteUrl}/member/login`
        const staffLoginUrl = `${siteUrl}/staff/login`

        return (
          <div key={org.id} className="rounded-lg border border-border p-4 hover:border-primary/50">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <h3 className="text-lg font-semibold text-foreground">{org.name}</h3>
                  <Badge
                    variant={
                      org.status === "active" ? "default" : org.status === "rejected" ? "destructive" : "secondary"
                    }
                  >
                    {org.status}
                  </Badge>
                  <Badge variant="outline">{org.subscription_status || "pending"}</Badge>
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Cooperative ID:</span>
                  <code className="rounded bg-primary/10 px-2 py-1 text-sm font-bold text-primary">
                    {org.cooperative_id}
                  </code>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => copyLink(org.cooperative_id, org.id, "id")}
                    className="h-7 px-2"
                  >
                    <Copy className="h-3 w-3 mr-1" />
                    {copiedId === org.id && copiedType === "id" ? "Copied!" : "Copy ID"}
                  </Button>
                </div>

                <div className="mt-3 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Portal Access Links:</p>

                  <div className="flex items-center gap-2 rounded-md bg-blue-50 dark:bg-blue-950/30 p-2">
                    <Users className="h-4 w-4 text-blue-600" />
                    <span className="text-xs text-blue-700 dark:text-blue-400">Member Login:</span>
                    <code className="flex-1 text-xs text-muted-foreground">{memberLoginUrl}</code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyLink(org.cooperative_id, org.id, "member")}
                      className="h-6 px-2 text-xs"
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      {copiedId === org.id && copiedType === "member" ? "Copied!" : "Copy"}
                    </Button>
                  </div>

                  <div className="flex items-center gap-2 rounded-md bg-purple-50 dark:bg-purple-950/30 p-2">
                    <Briefcase className="h-4 w-4 text-purple-600" />
                    <span className="text-xs text-purple-700 dark:text-purple-400">Staff Login:</span>
                    <code className="flex-1 text-xs text-muted-foreground">{staffLoginUrl}</code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyLink(org.cooperative_id, org.id, "staff")}
                      className="h-6 px-2 text-xs"
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      {copiedId === org.id && copiedType === "staff" ? "Copied!" : "Copy"}
                    </Button>
                  </div>

                  <p className="text-xs text-muted-foreground italic">
                    Members and staff use the Cooperative ID <strong>{org.cooperative_id}</strong> to identify their
                    organization during login.
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
                  {org.email && (
                    <div className="flex items-center gap-1">
                      <Mail className="h-4 w-4" />
                      {org.email}
                    </div>
                  )}
                  {org.phone && (
                    <div className="flex items-center gap-1">
                      <Phone className="h-4 w-4" />
                      {org.phone}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    <span>
                      Plan:{" "}
                      <span className="font-medium">
                        {org.subscription_plan?.replace("_", " ").toUpperCase() || "ANNUAL"}
                      </span>
                    </span>
                  </div>
                  {org.subscription_end_date && (
                    <div>
                      Expires:{" "}
                      <span className="font-medium">{new Date(org.subscription_end_date).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                {org.status === "active" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePause(org.id, org.status)}
                    disabled={loading === org.id}
                  >
                    <Pause className="h-4 w-4 mr-1" />
                    Pause
                  </Button>
                )}
                {org.status === "paused" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePause(org.id, org.status)}
                    disabled={loading === org.id}
                  >
                    <Play className="h-4 w-4 mr-1" />
                    Resume
                  </Button>
                )}

                {(org.status === "active" || org.status === "paused") && (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleSuspend(org.id, org.status)}
                    disabled={loading === org.id}
                  >
                    <Ban className="h-4 w-4 mr-1" />
                    Suspend
                  </Button>
                )}
                {org.status === "suspended" && (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => handleSuspend(org.id, org.status)}
                    disabled={loading === org.id}
                  >
                    Reactivate
                  </Button>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
