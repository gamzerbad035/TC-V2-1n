import { walletMode } from "@/lib/cooperative-wallet";
import { ensureCooperativeAccount } from "@/lib/cooperative-account-setup";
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
  const { data: setup, error: setupError } = await createAdminClient()
    .from("cooperative_receiving_setup")
    .select("status")
    .eq("organization_id", actor.organizationId)
    .maybeSingle();
  if (setupError)
    return NextResponse.json(
      { error: "Account setup status unavailable" },
      { status: 503 },
    );
  return NextResponse.json({
    account:
      data?.mode === (await walletMode(actor.organizationId))
        ? publicAccount(data)
        : null,
    setup: setup?.status || "not_started",
  });
}
export async function POST(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    const body = await request.json();
    if(!actor.isOwner) return NextResponse.json({error:"Only an owner can authorise receiving account setup."},{status:403});
    if (body.useRegisteredDetails === true) {
      if (body.consent !== true)
        return NextResponse.json(
          { error: "Authorize receiving-account setup to continue." },
          { status: 400 },
        );
      const saved = await createAdminClient()
        .from("organizations")
        .update({ receiving_account_consent: true })
        .eq("id", actor.organizationId);
      if (saved.error) throw Error("Authorization could not be saved");
      const setup = await ensureCooperativeAccount(actor.organizationId);
      await recordAdminEvent(
        request,
        actor,
        "wallet.receiving_account_setup",
        "info",
        { status: setup.status },
      );
      return NextResponse.json(setup);
    }
    const input = accountProfile.safeParse(body);
    if (!input.success)
      return NextResponse.json(
        {
          error:
            "Enter the authorized contact’s full name, email and phone, and confirm consent.",
        },
        { status: 400 },
      );
    const consent = await createAdminClient()
      .from("organizations")
      .update({ receiving_account_consent: true })
      .eq("id", actor.organizationId);
    if (consent.error) throw Error("Account authorization could not be saved");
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
