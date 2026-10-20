import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
export async function GET() {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json(
      { error: "Member login required" },
      { status: 401 },
    );
  const { data, error } = await createAdminClient()
    .from("transactions")
    .select(
      "id,transaction_type,amount,balance_before,balance_after,description,status,payment_method,reference_number,metadata,created_at",
    )
    .eq("member_id", session.memberId)
    .eq("organization_id", session.organizationId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error)
    return NextResponse.json(
      { error: "Your transaction history could not be loaded. Please retry." },
      { status: 503 },
    );
  return NextResponse.json({
    transactions: (data || []).map((t) => ({
      ...t,
      source_type: t.metadata?.savings_plan_id ? "savings" : "wallet",
    })),
  });
}
