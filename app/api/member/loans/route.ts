import { publicMember } from "@/lib/public-member";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getMemberSession();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();

    // Get member
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();

    if (memberError) {
      console.error("[v0] Member fetch error:", memberError);
    }

    // Get organization - use organizationId (UUID), not cooperativeId (string)
    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("id,name,cooperative_id")
      .eq("id", session.organizationId)
      .single();

    if (orgError) {
      console.error("[v0] Organization fetch error:", orgError);
    }

    // Get loans
    const { data: loans, error: loansError } = await supabase
      .from("loans")
      .select("*, loan_types(name, interest_rate, code)")
      .eq("member_id", session.memberId)
      .eq("organization_id", session.organizationId)
      .order("application_date", { ascending: false });

    if (loansError) {
      console.error("[v0] Loans fetch error:", loansError);
    }

    if (memberError || orgError || loansError || !member || !organization)
      return NextResponse.json(
        {
          error: "Loan account information could not be loaded. Please retry.",
        },
        { status: 503 },
      );
    return NextResponse.json({
      member: publicMember(member),
      organization,
      loans: loans || [],
    });
  } catch (error) {
    console.error("[v0] Loans API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
