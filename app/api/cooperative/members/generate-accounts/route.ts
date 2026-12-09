import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

// Generate a 10-digit numeric account number
function generateAccountNumber(organizationId: string, index: number): string {
  const orgHash = organizationId
    .replace(/-/g, "")
    .split("")
    .map((c) => c.charCodeAt(0) % 10)
    .slice(0, 4)
    .join("")
  const timestamp = (Date.now() + index).toString().slice(-6)
  return (orgHash + timestamp).padStart(10, "0").slice(0, 10)
}

export async function POST() {
  try {
    // Verify admin authentication
    const authClient = await createClient()
    const {
      data: { user },
    } = await authClient.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const adminClient = createAdminClient()

    // Get organization admin details
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    if (!orgAdmin) {
      return NextResponse.json({ error: "Not an admin" }, { status: 403 })
    }

    // Find all members without virtual account numbers
    const { data: membersWithoutAccount, error: fetchError } = await adminClient
      .from("members")
      .select("id, full_name, organization_id")
      .eq("organization_id", orgAdmin.organization_id)
      .is("virtual_account_number", null)

    if (fetchError) {
      console.error("Error fetching members:", fetchError)
      return NextResponse.json({ error: "Failed to fetch members" }, { status: 500 })
    }

    if (!membersWithoutAccount || membersWithoutAccount.length === 0) {
      return NextResponse.json({
        success: true,
        message: "All members already have account numbers",
        updated: 0,
      })
    }

    // Generate account numbers for each member
    let updatedCount = 0
    const errors: string[] = []

    for (let i = 0; i < membersWithoutAccount.length; i++) {
      const member = membersWithoutAccount[i]
      const accountNumber = generateAccountNumber(member.organization_id, i)

      const { error: updateError } = await adminClient
        .from("members")
        .update({
          virtual_account_number: accountNumber,
          virtual_account_bank: "CoovantaOS Bank",
          virtual_account_name: member.full_name,
        })
        .eq("id", member.id)

      if (updateError) {
        errors.push(`Failed to update ${member.full_name}: ${updateError.message}`)
      } else {
        updatedCount++
        console.log(`[v0] Generated account ${accountNumber} for ${member.full_name}`)
      }
    }

    // Log activity
    await adminClient.from("staff_activity_logs").insert({
      organization_id: orgAdmin.organization_id,
      staff_name: "Cooperative Admin",
      staff_role: "admin",
      action: "bulk_generate_accounts",
      action_category: "members",
      target_type: "members",
      details: {
        updated_count: updatedCount,
        total_without_account: membersWithoutAccount.length,
        errors: errors.length > 0 ? errors : undefined,
      },
    })

    return NextResponse.json({
      success: true,
      message: `Generated account numbers for ${updatedCount} members`,
      updated: updatedCount,
      errors: errors.length > 0 ? errors : undefined,
    })
  } catch (error) {
    console.error("Generate accounts error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
