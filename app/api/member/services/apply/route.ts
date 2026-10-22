import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    const { serviceId, notes, requestedAmount, purpose, additionalNotes } =
      body;

    if (!serviceId) {
      return NextResponse.json(
        { error: "Service ID required" },
        { status: 400 },
      );
    }

    const supabase = await createAdminClient();

    // Verify member exists and has completed profile
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select(
        "id, full_name, status, phone, address, occupation, date_of_birth, bank_account_number, bank_account_name, bank_code",
      )
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();

    if (memberError || !member) {
      console.error("Member fetch error:", memberError);
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Check if member profile is complete
    if (
      !member.phone ||
      !member.address ||
      !member.occupation ||
      !member.date_of_birth
    ) {
      return NextResponse.json(
        {
          error:
            "Please complete your profile before applying. Required: phone, address, occupation, date of birth.",
          profileIncomplete: true,
        },
        { status: 400 },
      );
    }

    // Check if member has bank details
    if (
      !member.bank_account_number ||
      !member.bank_account_name ||
      !member.bank_code
    ) {
      return NextResponse.json(
        {
          error:
            "Please add your bank account details in your profile before applying.",
          bankDetailsRequired: true,
        },
        { status: 400 },
      );
    }

    // Check member status
    if (member.status !== "approved" && member.status !== "active") {
      return NextResponse.json(
        {
          error:
            "Your membership is not yet approved. Please contact your cooperative administrator.",
        },
        { status: 400 },
      );
    }

    // Verify service exists and belongs to member's cooperative
    const { data: service, error: serviceError } = await supabase
      .from("cooperative_services")
      .select("*")
      .eq("id", serviceId)
      .eq("organization_id", session.organizationId)
      .eq("status", "active")
      .single();

    if (serviceError || !service) {
      console.error("Service fetch error:", serviceError);
      return NextResponse.json(
        { error: "Service not found or inactive" },
        { status: 404 },
      );
    }

    // Validate requested amount if provided
    const hasAmount =
      requestedAmount !== null &&
      requestedAmount !== undefined &&
      requestedAmount !== "";
    if (
      (hasAmount &&
        (!Number.isFinite(Number(requestedAmount)) ||
          Number(requestedAmount) <= 0)) ||
      (!hasAmount && Number(service.min_amount) > 0)
    )
      return NextResponse.json(
        { error: "A valid positive requested amount is required" },
        { status: 400 },
      );
    if (hasAmount) {
      const amount = Number(requestedAmount);
      if (service.min_amount && amount < service.min_amount) {
        return NextResponse.json(
          {
            error: `Minimum amount is ₦${service.min_amount.toLocaleString()}`,
          },
          { status: 400 },
        );
      }
      if (service.max_amount && amount > service.max_amount) {
        return NextResponse.json(
          {
            error: `Maximum amount is ₦${service.max_amount.toLocaleString()}`,
          },
          { status: 400 },
        );
      }
    }

    // Check for existing pending application
    const { data: existingApp, error: duplicateError } = await supabase
      .from("service_applications")
      .select("id, status")
      .eq("member_id", session.memberId)
      .eq("service_id", serviceId)
      .eq("status", "pending")
      .maybeSingle();

    if (duplicateError)
      return NextResponse.json(
        { error: "Application history unavailable. Please retry." },
        { status: 503 },
      );
    if (existingApp) {
      return NextResponse.json(
        { error: "You already have a pending application for this service" },
        { status: 400 },
      );
    }

    // Determine initial status based on auto-approval rules
    let initialStatus = "pending";
    let autoApproveReason = null;

    if (!service.requires_approval) {
      initialStatus = "approved";
      autoApproveReason = "Service does not require approval";
    } else if (
      service.auto_approve_limit &&
      requestedAmount &&
      Number(requestedAmount) <= service.auto_approve_limit
    ) {
      initialStatus = "approved";
      autoApproveReason = `Amount within auto-approve limit of ₦${service.auto_approve_limit}`;
    }

    // Create application with all fields
    const applicationData: {
      approved_at?: string;
      reviewed_at?: string;
      admin_notes?: string | null;
      member_id: string;
      organization_id: string;
      service_id: string;
      requested_amount: number | null;
      purpose: string | null;
      additional_notes: string | null;
      status: string;
      application_date: string;
      documents: string[];
    } = {
      member_id: session.memberId,
      organization_id: session.organizationId,
      service_id: serviceId,
      requested_amount: requestedAmount ? Number(requestedAmount) : null,
      purpose: purpose || null,
      additional_notes: additionalNotes || notes || null,
      status: initialStatus,
      application_date: new Date().toISOString(),
      documents: [],
    };

    if (initialStatus === "approved") {
      applicationData.approved_at = new Date().toISOString();
      applicationData.reviewed_at = new Date().toISOString();
      applicationData.admin_notes = autoApproveReason;
    }

    const { data: application, error } = await supabase
      .from("service_applications")
      .insert(applicationData)
      .select()
      .single();

    if (error?.code === "23505")
      return NextResponse.json(
        {
          error:
            "You already have a pending application. Refresh to see its status.",
        },
        { status: 409 },
      );
    if (error) {
      console.error("Application creation error:", error);
      return NextResponse.json(
        { error: "Failed to submit application. Please retry." },
        { status: 500 },
      );
    }

    // Create notification for cooperative admins
    const { data: admins } = await supabase
      .from("organization_admins")
      .select("user_id")
      .eq("organization_id", session.organizationId);

    if (admins && admins.length > 0) {
      const notifications = admins.map((admin) => ({
        user_id: admin.user_id,
        organization_id: session.organizationId,
        type: "application",
        title: "New Service Application",
        message: `${member.full_name} applied for ${service.service_name}`,
        link: `/auth/cooperative/applications`,
        is_read: false,
      }));

      await supabase.from("notifications").insert(notifications);
    }

    return NextResponse.json({
      success: true,
      application,
      message:
        initialStatus === "approved"
          ? "Your application has been auto-approved!"
          : "Your application has been submitted successfully and is pending review.",
    });
  } catch (error: any) {
    console.error("Service apply error:", error);
    return NextResponse.json(
      { error: "Application service unavailable. Please retry." },
      { status: 500 },
    );
  }
}
