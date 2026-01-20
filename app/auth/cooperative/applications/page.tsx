import { Suspense } from "react"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { ApplicationsManager } from "@/components/cooperative/applications-manager"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { Card } from "@/components/ui/card"
import { Loader2 } from "lucide-react"

export default async function ApplicationsPage() {
  const authClient = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await authClient.auth.getUser()

  if (!user) {
    redirect("/auth/login")
  }

  let organizationId: string | null = null

  try {
    const { data: adminData } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .maybeSingle()

    organizationId = adminData?.organization_id || null

    if (!organizationId) {
      const { data: coopUser } = await adminClient
        .from("cooperative_users")
        .select("organization_id")
        .eq("user_id", user.id)
        .in("role", ["admin", "cooperative_admin"])
        .maybeSingle()

      organizationId = coopUser?.organization_id || null
    }
  } catch (error) {
    console.error("[v0] Error fetching organization:", error)
  }

  if (!organizationId) {
    redirect("/auth/login")
  }

  const { data: organization } = await adminClient.from("organizations").select("*").eq("id", organizationId).single()

  if (!organization) {
    redirect("/auth/login")
  }

  let loans: any[] = []
  let services: any[] = []

  // Fetch loans with member and loan type info
  try {
    const { data: loansData, error: loansError } = await adminClient
      .from("loans")
      .select(`
        id,
        loan_amount,
        interest_rate,
        duration_months,
        purpose,
        status,
        rejection_reason,
        created_at,
        member_id,
        loan_type_id,
        paystack_account_number,
        paystack_account_name,
        paystack_bank_name,
        paystack_customer_code
      `)
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })

    if (loansError) {
      console.error("[v0] Error fetching loans:", loansError)
    } else if (loansData && loansData.length > 0) {
      // Get unique member IDs and loan type IDs
      const memberIds = [...new Set(loansData.map((l) => l.member_id).filter(Boolean))]
      const loanTypeIds = [...new Set(loansData.map((l) => l.loan_type_id).filter(Boolean))]

      let membersMap: Record<string, any> = {}
      if (memberIds.length > 0) {
        const { data: membersData } = await adminClient
          .from("members")
          .select(
            "id, full_name, member_id, email, phone, address, occupation, bank_account_number, bank_account_name, bank_code",
          )
          .in("id", memberIds)

        if (membersData) {
          membersMap = Object.fromEntries(membersData.map((m) => [m.id, m]))
        }
      }

      // Fetch loan types
      let loanTypesMap: Record<string, any> = {}
      if (loanTypeIds.length > 0) {
        const { data: loanTypesData } = await adminClient.from("loan_types").select("id, name").in("id", loanTypeIds)

        if (loanTypesData) {
          loanTypesMap = Object.fromEntries(loanTypesData.map((lt) => [lt.id, lt]))
        }
      }

      // Combine data
      loans = loansData
        .map((loan) => ({
          ...loan,
          members: membersMap[loan.member_id] || null,
          loan_types: loanTypesMap[loan.loan_type_id] || null,
        }))
        .filter((loan) => loan.members !== null) // Filter out loans with missing members
    }
  } catch (error) {
    console.error("[v0] Exception fetching loans:", error)
  }

  // Fetch service applications with member and service info
  try {
    const { data: servicesData, error: servicesError } = await adminClient
      .from("service_applications")
      .select(`
        id,
        notes,
        status,
        rejection_reason,
        created_at,
        member_id,
        service_id
      `)
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })

    if (servicesError) {
      console.error("[v0] Error fetching services:", servicesError)
    } else if (servicesData && servicesData.length > 0) {
      // Get unique member IDs and service IDs
      const memberIds = [...new Set(servicesData.map((s) => s.member_id).filter(Boolean))]
      const serviceIds = [...new Set(servicesData.map((s) => s.service_id).filter(Boolean))]

      let membersMap: Record<string, any> = {}
      if (memberIds.length > 0) {
        const { data: membersData } = await adminClient
          .from("members")
          .select(
            "id, full_name, member_id, email, phone, address, occupation, bank_account_number, bank_account_name, bank_code",
          )
          .in("id", memberIds)

        if (membersData) {
          membersMap = Object.fromEntries(membersData.map((m) => [m.id, m]))
        }
      }

      // Fetch cooperative services
      let servicesMap: Record<string, any> = {}
      if (serviceIds.length > 0) {
        const { data: coopServicesData } = await adminClient
          .from("cooperative_services")
          .select("id, service_name")
          .in("id", serviceIds)

        if (coopServicesData) {
          servicesMap = Object.fromEntries(coopServicesData.map((s) => [s.id, s]))
        }
      }

      // Combine data
      services = servicesData
        .map((service) => ({
          ...service,
          members: membersMap[service.member_id] || null,
          cooperative_services: servicesMap[service.service_id] || null,
        }))
        .filter((service) => service.members !== null) // Filter out services with missing members
    }
  } catch (error) {
    console.error("[v0] Exception fetching services:", error)
  }

  const { count: pendingMembersCount } = await adminClient
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "pending")

  console.log("[v0] Loaded:", loans.length, "loans,", services.length, "services")

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={pendingMembersCount || 0} />

      <div className="container mx-auto p-6 max-w-7xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold">Applications</h1>
          <p className="text-muted-foreground mt-2">Review and manage member loan and service applications</p>
        </div>

        <Suspense
          fallback={
            <Card className="p-12 text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4" />
              <p className="text-muted-foreground">Loading applications...</p>
            </Card>
          }
        >
          <ApplicationsManager organizationId={organization.id} initialLoans={loans} initialServices={services} />
        </Suspense>
      </div>
    </div>
  )
}
