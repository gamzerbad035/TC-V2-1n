import { createServerClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const supabase = await createServerClient()
    const body = await request.json()
    const { serviceId, memberId, organizationId, requestedAmount, purpose, additionalNotes } = body

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: member } = await supabase
      .from("members")
      .select(
        "id, full_name, phone, address, occupation, date_of_birth, status, user_id, bank_account_number, bank_account_name, bank_code",
      )
      .eq("id", memberId)
      .eq("user_id", user.id)
      .single()

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    if (!member.phone || !member.address || !member.occupation || !member.date_of_birth) {
      return NextResponse.json(
        {
          error:
            "Please complete your profile before applying for services. Required: phone, address, occupation, date of birth.",
          profileIncomplete: true,
        },
        { status: 400 },
      )
    }

    if (!member.bank_account_number || !member.bank_account_name || !member.bank_code) {
      return NextResponse.json(
        {
          error:
            "Please add your bank account details in your profile before applying for services. This is required for processing.",
          bankDetailsRequired: true,
        },
        { status: 400 },
      )
    }

    if (member.status !== "approved" && member.status !== "active") {
      return NextResponse.json(
        {
          error: "Your membership is not yet approved. Please contact your cooperative administrator.",
        },
        { status: 400 },
      )
    }

    // Get service details
    const { data: service } = await supabase.from("cooperative_services").select("*").eq("id", serviceId).single()

    if (!service) {
      return NextResponse.json({ error: "Service not found" }, { status: 404 })
    }

    // Validate amount
    if (service.min_amount && requestedAmount < service.min_amount) {
      return NextResponse.json({ error: `Minimum amount is ₦${service.min_amount}` }, { status: 400 })
    }
    if (service.max_amount && requestedAmount > service.max_amount) {
      return NextResponse.json({ error: `Maximum amount is ₦${service.max_amount}` }, { status: 400 })
    }

    // Determine initial status based on auto-approval rules
    let initialStatus = "pending"
    if (!service.requires_approval) {
      initialStatus = "approved"
    } else if (service.auto_approve_limit && requestedAmount <= service.auto_approve_limit) {
      initialStatus = "approved"
    }

    // Create application
    const applicationData: any = {
      service_id: serviceId,
      member_id: memberId,
      organization_id: organizationId,
      requested_amount: requestedAmount ? Number(requestedAmount) : null,
      purpose: purpose || null,
      additional_notes: additionalNotes || null,
      status: initialStatus,
      application_date: new Date().toISOString(),
      documents: [],
    }

    if (initialStatus === "approved") {
      applicationData.reviewed_at = new Date().toISOString()
      applicationData.approved_at = new Date().toISOString()
      applicationData.admin_notes = "Auto-approved based on service rules"
    }

    const { data: application, error } = await supabase
      .from("service_applications")
      .insert(applicationData)
      .select()
      .single()

    if (error) {
      console.error("Error creating application:", error)
      return NextResponse.json({ error: `Failed to submit application: ${error.message}` }, { status: 500 })
    }

    // Create notification for cooperative admins
    const { data: admins } = await supabase
      .from("organization_admins")
      .select("user_id")
      .eq("organization_id", organizationId)

    if (admins && admins.length > 0) {
      const notifications = admins.map((admin) => ({
        user_id: admin.user_id,
        organization_id: organizationId,
        type: "application",
        title: "New Service Application",
        message: `${member.full_name} applied for ${service.service_name}`,
        link: `/auth/cooperative/applications/${application.id}`,
        is_read: false,
      }))

      await supabase.from("notifications").insert(notifications)
    }

    return NextResponse.json({ application })
  } catch (error) {
    console.error("[v0] Error in apply service API:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
