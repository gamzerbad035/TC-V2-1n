import { NextResponse } from "next/server";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  accountProfile,
  generateReceivingAccount,
  publicAccount,
} from "@/lib/cooperative-receiving-account";
export async function GET() {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { data, error } = await createAdminClient()
    .from("cooperative_receiving_accounts")
    .select("status,account_number,account_name,bank_name,mode")
    .eq("organization_id", actor.organizationId)
    .maybeSingle();
  if (error)
    return NextResponse.json(
      { error: "Receiving account could not be loaded" },
      { status: 503 },
    );
  return NextResponse.json({ account: publicAccount(data) });
}
export async function POST(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    const input = accountProfile.safeParse(await request.json());
    if (!input.success)
      return NextResponse.json(
        {
          error:
            "Enter the authorized contact’s full name, email and phone, and confirm consent.",
        },
        { status: 400 },
      );
    const account = await generateReceivingAccount(
      actor.organizationId,
      input.data,
    );
    await recordAdminEvent(
      request,
      actor,
      "wallet.receiving_account_generated",
      "success",
      { mode: account?.mode },
    );
    return NextResponse.json({ account });
  } catch (e) {
    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : "Account generation failed",
        help: "Live accounts require Paystack approval and any requested customer identity verification. Test accounts cannot receive real money.",
      },
      { status: 409 },
    );
  }
}
