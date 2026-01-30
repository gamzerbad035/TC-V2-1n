import { createAdminClient } from "@/lib/supabase/server"
import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const adminClient = createAdminClient()

    // Verify super admin
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: superAdmin } = await supabase
      .from("super_admins")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Super admin access required" }, { status: 403 })
    }

    const body = await request.json()
    const { organizationId, confirmName, reason } = body

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    // Get organization details
    const { data: organization, error: orgError } = await adminClient
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single()

    if (orgError || !organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    // Verify confirmation name matches
    if (confirmName !== organization.name) {
      return NextResponse.json({ 
        error: "Confirmation failed: Organization name does not match" 
      }, { status: 400 })
    }

    // Archive organization data before deletion (for audit purposes)
    const archiveData = {
      organization_id: organization.id,
      organization_name: organization.name,
      cooperative_id: organization.cooperative_id,
      email: organization.email,
      phone: organization.phone,
      subscription_plan: organization.subscription_plan,
      subscription_status: organization.subscription_status,
      deleted_by: user.id,
      deleted_at: new Date().toISOString(),
      reason: reason || "No reason provided",
      organization_data: organization,
    }

    // Store in deleted_organizations_archive table
    const { error: archiveError } = await adminClient
      .from("deleted_organizations_archive")
      .insert(archiveData)

    if (archiveError) {
      console.error("Archive error (continuing with deletion):", archiveError)
      // Continue even if archive fails - we don't want to block deletion
    }

    // Delete related data in order (due to foreign key constraints)
    // 1. Delete member-related data
    const { data: members } = await adminClient
      .from("members")
      .select("id")
      .eq("organization_id", organizationId)

    const memberIds = members?.map(m => m.id) || []

    if (memberIds.length > 0) {
      // Delete savings contributions
      await adminClient
        .from("savings_contributions")
        .delete()
        .eq("organization_id", organizationId)

      // Delete member program enrollments
      await adminClient
        .from("member_program_enrollments")
        .delete()
        .eq("organization_id", organizationId)

      // Delete member wallets
      await adminClient
        .from("member_wallets")
        .delete()
        .in("member_id", memberIds)

      // Delete transactions
      await adminClient
        .from("transactions")
        .delete()
        .eq("organization_id", organizationId)

      // Delete loan-related data
      await adminClient
        .from("loan_repayments")
        .delete()
        .eq("organization_id", organizationId)

      await adminClient
        .from("loans")
        .delete()
        .eq("organization_id", organizationId)

      // Delete members
      await adminClient
        .from("members")
        .delete()
        .eq("organization_id", organizationId)
    }

    // 2. Delete staff
    await adminClient
      .from("staff")
      .delete()
      .eq("organization_id", organizationId)

    // 3. Delete savings programs
    await adminClient
      .from("savings_programs")
      .delete()
      .eq("organization_id", organizationId)

    // 4. Delete loan products
    await adminClient
      .from("loan_products")
      .delete()
      .eq("organization_id", organizationId)

    // 5. Delete organization admins
    await adminClient
      .from("organization_admins")
      .delete()
      .eq("organization_id", organizationId)

    // 6. Delete paystack settings
    await adminClient
      .from("paystack_settings")
      .delete()
      .eq("organization_id", organizationId)

    // 7. Delete SMS credits
    await adminClient
      .from("sms_credits")
      .delete()
      .eq("organization_id", organizationId)

    // 8. Delete broadcasts
    await adminClient
      .from("broadcasts")
      .delete()
      .eq("organization_id", organizationId)

    // 9. Finally delete the organization
    const { error: deleteError } = await adminClient
      .from("organizations")
      .delete()
      .eq("id", organizationId)

    if (deleteError) {
      console.error("Organization deletion error:", deleteError)
      return NextResponse.json({ 
        error: "Failed to delete organization. Some related data may still exist.",
        details: deleteError.message 
      }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message: `Cooperative "${organization.name}" has been permanently deleted`,
      deletedOrganization: {
        id: organization.id,
        name: organization.name,
        cooperativeId: organization.cooperative_id,
      },
    })
  } catch (error) {
    console.error("Delete organization error:", error)
    return NextResponse.json({ 
      error: "An unexpected error occurred while deleting the organization" 
    }, { status: 500 })
  }
}
