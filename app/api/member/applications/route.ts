import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get member
    const { data: member } = await supabase.from("members").select("*").eq("id", session.memberId).single()

    // Get organization
    const { data: organization } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", session.organizationId)
      .single()

    // Get service applications
    const { data: serviceApps } = await supabase
      .from("service_applications")
      .select("*, cooperative_services(service_name, category)")
      .eq("member_id", session.memberId)
      .order("created_at", { ascending: false })

    // Get loan applications
    const { data: loanApps } = await supabase
      .from("loans")
      .select("*, loan_types(name)")
      .eq("member_id", session.memberId)
      .in("status", ["pending", "approved", "rejected"])
      .order("application_date", { ascending: false })

    // Combine applications
    const applications = [
      ...(serviceApps || []).map((app: any) => ({
        ...app,
        type: "service",
      })),
      ...(loanApps || []).map((loan: any) => ({
        id: loan.id,
        status: loan.status,
        application_date: loan.application_date,
        created_at: loan.application_date,
        loan_types: loan.loan_types,
        rejection_reason: loan.rejection_reason,
        type: "loan",
      })),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

    return NextResponse.json({
      member,
      organization,
      applications,
    })
  } catch (error) {
    console.error("Applications API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
