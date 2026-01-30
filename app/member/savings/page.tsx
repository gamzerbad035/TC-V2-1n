"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { MemberNav } from "@/components/member/member-nav"
import { MemberSavingsDashboard } from "@/components/member/member-savings-dashboard"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"

export default function MemberSavingsPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [member, setMember] = useState<any>(null)
  const [organization, setOrganization] = useState<any>(null)

  useEffect(() => {
    fetchMemberData()
  }, [])

  const fetchMemberData = async () => {
    try {
      const res = await fetch("/api/member/wallet", { credentials: "include" })

      if (res.status === 401) {
        router.push("/member/login")
        return
      }

      const data = await res.json()
      setMember(data.member)
      setOrganization(data.organization)
    } catch (error) {
      console.error("Error fetching member data:", error)
      toast.error("Failed to load member data")
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-8 w-48 mb-8" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  if (!member) return null

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />
      <MemberSavingsDashboard memberId={member.id} organizationId={organization.id} />
    </div>
  )
}
