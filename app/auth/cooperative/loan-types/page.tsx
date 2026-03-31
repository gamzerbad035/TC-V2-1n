import { redirect } from "next/navigation"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { ProductsServicesManager } from "@/components/cooperative/products-services-manager"

export const dynamic = "force-dynamic"

export default async function ProductsServicesPage() {
  const supabase = await createClient()
  const adminClient = createAdminClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await adminClient
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  let organizationId = orgAdmin?.organization_id

  if (!organizationId) {
    const { data: coopUser } = await adminClient
      .from("cooperative_users")
      .select("organization_id")
      .eq("user_id", user.id)
      .in("role", ["admin", "cooperative_admin"])
      .maybeSingle()

    organizationId = coopUser?.organization_id
  }

  if (!organizationId) redirect("/auth/login")

  const { data: organization } = await adminClient.from("organizations").select("*").eq("id", organizationId).maybeSingle()

  if (!organization) redirect("/auth/login")

  const { data: loanTypes } = await adminClient
    .from("loan_types")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })

  const { data: services } = await adminClient
    .from("cooperative_services")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} pendingCount={0} />

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Products & Services</h1>
          <p className="text-muted-foreground">Manage loan products and services offered to your members</p>
        </div>

        <ProductsServicesManager
          loanTypes={loanTypes || []}
          services={services || []}
          organizationId={organization.id}
        />
      </main>
    </div>
  )
}
