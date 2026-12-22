import { programmeMode } from "@/lib/programme-mode";
import { NextResponse } from "next/server";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Administrator required" },
        { status: 403 },
      );
    const orgAdmin = { organization_id: actor.organizationId },
      adminClient = createAdminClient();
    const mode = await programmeMode(orgAdmin.organization_id);
    const { data: requests, error } = await adminClient
      .from("savings_contribution_requests")
      .select(
        `
        id,
        member_id,
        enrollment_id,
        organization_id,
        request_type,
        amount,
        status,
        reason,
        notes,
        reviewed_by,
        reviewed_at,
        created_at,
        updated_at
      `,
      )
      .eq("organization_id", orgAdmin.organization_id)
      .order("created_at", { ascending: false })
      .eq("financial_mode", mode);

    if (error) {
      console.error("Error fetching savings requests:", error);
      return NextResponse.json(
        {
          error: "Failed to fetch requests",
        },
        { status: 500 },
      );
    }

    // If no requests, return empty array immediately
    if (!requests || requests.length === 0) {
      return NextResponse.json({ requests: [], mode });
    }

    // Fetch member and enrollment details separately to avoid join issues
    const memberIds = [...new Set(requests.map((r) => r.member_id))];
    const enrollmentIds = [...new Set(requests.map((r) => r.enrollment_id))];

    // Get members data
    const { data: members, error: memberError } = await adminClient
      .from("members")
      .select("id, full_name, first_name, last_name, email")
      .eq("organization_id", orgAdmin.organization_id)
      .in("id", memberIds);

    // Get enrollments with program data — join via program_id FK
    const { data: enrollments, error: enrollmentError } = await adminClient
      .from("member_program_enrollments")
      .select(
        `
        id,
        enrolled_amount,member_id,
        savings_programs:program_id (
          id,
          program_name
        )
      `,
      )
      .eq("organization_id", orgAdmin.organization_id)
      .in("id", enrollmentIds)
      .eq("financial_mode", mode);

    if (memberError || enrollmentError)
      throw Error("Could not verify the withdrawal details.");
    // Create lookup maps
    const memberMap = new Map(members?.map((m) => [m.id, m]) || []);
    const enrollmentMap = new Map(enrollments?.map((e) => [e.id, e]) || []);

    // Combine the data
    const enrichedRequests = requests.map((request) => {
      const member = memberMap.get(request.member_id);
      const record = enrollmentMap.get(request.enrollment_id);
      const enrollment =
        record?.member_id === request.member_id ? record : null;

      const related = enrollment?.savings_programs;
      const programme = Array.isArray(related) ? related[0] : related;
      return {
        ...request,
        verified: !!member && !!enrollment && !!programme,
        member: member
          ? {
              id: member.id,
              first_name:
                member.first_name ||
                member.full_name?.split(" ")[0] ||
                "Unknown",
              last_name:
                member.last_name ||
                member.full_name?.split(" ").slice(1).join(" ") ||
                "",
              full_name:
                member.full_name ||
                `${member.first_name || ""} ${member.last_name || ""}`.trim() ||
                "Unknown",
              email: member.email || "N/A",
            }
          : {
              id: request.member_id,
              first_name: "Unknown",
              last_name: "Member",
              full_name: "Unknown Member",
              email: "N/A",
            },
        enrollment: enrollment
          ? {
              current_balance: enrollment.enrolled_amount ?? null,
              savings_program: programme || {
                program_name: "Programme unavailable",
              },
            }
          : {
              current_balance: null,
              savings_program: { program_name: "Programme unavailable" },
            },
      };
    });

    return NextResponse.json({ requests: enrichedRequests, mode });
  } catch (error: any) {
    console.error("Unexpected error in savings-requests:", error);
    return NextResponse.json(
      {
        error: "Internal server error",
      },
      { status: 500 },
    );
  }
}
