import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { OrgNav } from "@/components/org/org-nav"
import { MembersList } from "@/components/org/members-list"
import { PlusCircle } from "lucide-react"
import Link from "next/link"

export default async function MembersPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await supabase
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .single()

  if (!orgAdmin) redirect("/auth/login")

  const { data: organization } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", orgAdmin.organization_id)
    .single()

  if (!organization) redirect("/auth/login")

  // Get all members
  const { data: members } = await supabase
    .from("members")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })

  return (
    <div className="min-h-screen bg-background">
      <OrgNav user={user} organization={organization} />

      <main className="container mx-auto p-6">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Members</h1>
            <p className="text-muted-foreground">Manage your cooperative members</p>
          </div>
          <Link href="/auth/cooperative/members/new">
            <Button>
              <PlusCircle className="mr-2 h-4 w-4" />
              Add Member
            </Button>
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>All Members</CardTitle>
            <CardDescription>View and manage member applications and profiles</CardDescription>
          </CardHeader>
          <CardContent>
            <MembersList members={members || []} organizationId={organization.id} />
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
