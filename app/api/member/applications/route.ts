import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { publicMember } from "@/lib/public-member";

export async function GET() {
  try {
    const session = await getMemberSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const db = createAdminClient();
    const [member, organization, serviceApps, loanApps] = await Promise.all([
      db.from("members").select("*").eq("id", session.memberId).eq("organization_id", session.organizationId).single(),
      db.from("organizations").select("id,name,cooperative_id").eq("id", session.organizationId).single(),
      db.from("service_applications").select("*, cooperative_services(service_name,category)").eq("member_id", session.memberId).eq("organization_id", session.organizationId).order("created_at", { ascending: false }),
      db.from("loans").select("id,status,application_date,loan_amount,purpose,rejection_reason,loan_types(name)").eq("member_id", session.memberId).eq("organization_id", session.organizationId).order("application_date", { ascending: false }),
    ]);
    if (!member.data || !organization.data || [member, organization, serviceApps, loanApps].some(result => result.error))
      return NextResponse.json({ error: "Your applications could not be loaded. Please retry." }, { status: 503 });
    const applications = [
      ...(serviceApps.data || []).map(app => ({ ...app, type: "service" })),
      ...(loanApps.data || []).map(loan => ({
        ...loan, type: "loan", created_at: loan.application_date, requested_amount: loan.loan_amount,
      })),
    ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return NextResponse.json({ member: publicMember(member.data), organization: organization.data, applications }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Applications are temporarily unavailable." }, { status: 503 });
  }
}
