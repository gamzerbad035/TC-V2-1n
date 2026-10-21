import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/staff-access";
import { createAdminClient } from "@/lib/supabase/server";
export async function GET() {
  try {
    const { session, denied } = await staffAccess("reports");
    if (denied) return denied;
    const { data, error } = await createAdminClient()
      .from("cooperative_wallets")
      .select("balance")
      .eq("organization_id", session!.organizationId)
      .maybeSingle();
    if (error) throw error;
    return NextResponse.json(
      { wallet: data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Cooperative wallet unavailable." },
      { status: 503 },
    );
  }
}
