import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const organizationId = searchParams.get("organizationId")

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get organization details to check subscription plan
    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("subscription_plan")
      .eq("id", organizationId)
      .single()

    if (orgError || !organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    // Get member statistics
    const { data: members, error: membersError } = await supabase
      .from("members")
      .select("id, status, created_at")
      .eq("organization_id", organizationId)

    if (membersError) {
      console.error("Error fetching member stats:", membersError)
      return NextResponse.json({ error: "Failed to fetch member statistics" }, { status: 500 })
    }

    // Calculate statistics
    const totalRegistered = members?.length || 0
    const activeMembers = members?.filter((m) => m.status === "active").length || 0
    const pendingMembers = members?.filter((m) => m.status === "pending").length || 0
    const suspendedMembers = members?.filter((m) => m.status === "suspended").length || 0
    const inactiveMembers = members?.filter((m) => m.status === "inactive").length || 0
    
    // Members who have left (inactive + suspended can be considered as "left")
    const membersLeft = inactiveMembers + suspendedMembers

    // Get subscription plan limits
    const planLimits = {
      trial: 10,
      basic_monthly: 100,
      basic_annual: 100,
      standard_monthly: 500,
      standard_annual: 500,
      premium_monthly: null, // Unlimited
      premium_annual: null, // Unlimited
    }

    const maxMembers = planLimits[organization.subscription_plan as keyof typeof planLimits] || null
    const percentageUsed = maxMembers ? Math.round((totalRegistered / maxMembers) * 100) : 0

    return NextResponse.json({
      success: true,
      stats: {
        totalRegistered,
        activeMembers,
        pendingMembers,
        suspendedMembers,
        inactiveMembers,
        membersLeft,
        maxMembers,
        percentageUsed,
        subscriptionPlan: organization.subscription_plan,
      },
    })
  } catch (error) {
    console.error("Get member stats error:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    )
  }
}
