import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { publicAccount } from "@/lib/cooperative-receiving-account";
export async function GET() {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json(
      { error: "Member sign in required" },
      { status: 401 },
    );
  const { data, error } = await createAdminClient()
    .from("cooperative_receiving_accounts")
    .select("status,account_number,account_name,bank_name,mode")
    .eq("organization_id", session.organizationId)
    .maybeSingle();
  return error
    ? NextResponse.json(
        { error: "Cooperative account unavailable" },
        { status: 503 },
      )
    : NextResponse.json({ account: publicAccount(data) });
}
