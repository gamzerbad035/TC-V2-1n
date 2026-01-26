import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const organizationId = searchParams.get("organizationId")

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    // Authenticate user
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Verify user has access to this organization
    const { data: orgAdmin } = await supabase
      .from("organization_admins")
      .select("role")
      .eq("user_id", user.id)
      .eq("organization_id", organizationId)
      .single()

    if (!orgAdmin) {
      return NextResponse.json({ error: "Unauthorized: No access to this organization" }, { status: 403 })
    }

    // Get organization subscription details
    const { data: organization } = await supabase
      .from("organizations")
      .select("subscription_plan, subscription_status, subscription_start_date, subscription_end_date")
      .eq("id", organizationId)
      .single()

    if (!organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    // Get member count
    const { count: memberCount } = await supabase
      .from("members")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("status", "active")

    // Get admin count
    const { count: adminCount } = await supabase
      .from("organization_admins")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", organizationId)

    // Get SMS usage (if tracking table exists)
    const { data: smsUsage } = await supabase
      .from("subscription_usage_tracking")
      .select("sms_sent")
      .eq("organization_id", organizationId)
      .eq("usage_month", new Date().toISOString().slice(0, 7)) // Current month YYYY-MM
      .single()

    return NextResponse.json({
      plan: organization.subscription_plan,
      status: organization.subscription_status,
      startDate: organization.subscription_start_date,
      endDate: organization.subscription_end_date,
      memberCount: memberCount || 0,
      adminCount: adminCount || 0,
      smsUsed: smsUsage?.sms_sent || 0,
    })
  } catch (error) {
    console.error("[v0] Subscription API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
