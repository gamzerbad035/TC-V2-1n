import { programmeMode } from "@/lib/programme-mode";
import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get organization - use admin client to bypass RLS issues
    const adminClient = createAdminClient();

    const { data: orgAdmin, error: adminError } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError) {
      console.error("Admin lookup error:", adminError);
      return NextResponse.json(
        { error: "Failed to verify admin status" },
        { status: 500 },
      );
    }

    if (!orgAdmin) {
      return NextResponse.json({ error: "Not an admin" }, { status: 403 });
    }

    // Get all savings requests for this organization using admin client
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
      .eq("financial_mode", await programmeMode(orgAdmin.organization_id));

    if (error) {
      console.error("Error fetching savings requests:", error);
      return NextResponse.json(
        {
          error: "Failed to fetch requests",
          details: error.message,
        },
        { status: 500 },
      );
    }

    // If no requests, return empty array immediately
    if (!requests || requests.length === 0) {
      return NextResponse.json({ requests: [] });
    }

    // Fetch member and enrollment details separately to avoid join issues
    const memberIds = [...new Set(requests.map((r) => r.member_id))];
    const enrollmentIds = [...new Set(requests.map((r) => r.enrollment_id))];

    // Get members data
    const { data: members } = await adminClient
      .from("members")
      .select("id, full_name, first_name, last_name, email")
      .in("id", memberIds);

    // Get enrollments with program data — join via program_id FK
    const { data: enrollments } = await adminClient
      .from("member_program_enrollments")
      .select(
        `
        id,
        enrolled_amount,
        savings_programs:program_id (
          id,
          program_name
        )
      `,
      )
      .in("id", enrollmentIds)
      .eq("financial_mode", await programmeMode(orgAdmin.organization_id));

    // Create lookup maps
    const memberMap = new Map(members?.map((m) => [m.id, m]) || []);
    const enrollmentMap = new Map(enrollments?.map((e) => [e.id, e]) || []);

    // Combine the data
    const enrichedRequests = requests.map((request) => {
      const member = memberMap.get(request.member_id);
      const enrollment = enrollmentMap.get(request.enrollment_id);

      return {
        ...request,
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
              current_balance: enrollment.enrolled_amount || 0,
              savings_program: enrollment.savings_programs || {
                program_name: "Unknown Program",
              },
            }
          : {
              current_balance: 0,
              savings_program: { program_name: "Unknown Program" },
            },
      };
    });

    return NextResponse.json({ requests: enrichedRequests });
  } catch (error: any) {
    console.error("Unexpected error in savings-requests:", error);
    return NextResponse.json(
      {
        error: "Internal server error",
        details: error?.message || "Unknown error",
      },
      { status: 500 },
    );
  }
}
