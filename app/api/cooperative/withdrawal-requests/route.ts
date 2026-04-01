import { type NextRequest, NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const supabase = await createClient()
    const adminClient = createAdminClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .maybeSingle()

    if (!orgAdmin?.organization_id) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    // Fetch withdrawal requests with member details
    const { data: requests, error } = await adminClient
      .from("withdrawal_requests")
      .select(`
        *,
        members!inner (
          id,
          full_name,
          first_name,
          last_name,
          email,
          phone,
          member_id,
          bank_account_number,
          bank_account_name,
          bank_code,
          bank_name
        ),
        savings_plans (
          id,
          plan_name,
          current_amount,
          target_amount
        )
      `)
      .eq("organization_id", orgAdmin.organization_id)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("[v0] Error fetching withdrawal requests:", error)
      return NextResponse.json({ error: "Failed to fetch requests" }, { status: 500 })
    }

    return NextResponse.json({ requests: requests || [] })
  } catch (error) {
    console.error("[v0] Withdrawal requests API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
