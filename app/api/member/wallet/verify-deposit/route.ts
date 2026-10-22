import { settleVerifiedCheckout } from "@/lib/paystack-checkout-settlement";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { paymentSettings, provider } from "@/lib/cooperative-wallet";
export async function POST(request: Request) {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    const { reference } = await request.json();
    if (
      typeof reference !== "string" ||
      !/^TCM-[0-9a-f-]{36}$/i.test(reference)
    )
      return NextResponse.json(
        {
          error:
            "This payment needs reconciliation by your cooperative. Use a payment started from your wallet.",
        },
        { status: 400 },
      );
    const db = createAdminClient(),
      { data: intent, error } = await db
        .from("member_payment_intents")
        .select("id,amount")
        .eq("reference", reference)
        .eq("member_id", session.memberId)
        .eq("organization_id", session.organizationId)
        .maybeSingle();
    if (error || !intent)
      return NextResponse.json(
        { error: "Payment does not belong to this member" },
        { status: 404 },
      );
    const settings = await paymentSettings(session.organizationId),
      mode = settings.secret_key.startsWith("sk_test_") ? "test" : "live";
    const d = await provider(
      "transaction/verify/" + encodeURIComponent(reference),
      settings.secret_key,
    );
    if (
      d.status !== "success" ||
      d.reference !== reference ||
      d.currency !== "NGN" ||
      d.domain !== mode ||
      d.amount !== Math.round(Number(intent.amount) * 100) ||
      !Number.isSafeInteger(d.fees) ||
      d.fees < 0 ||
      d.fees >= d.amount ||
      !d.id ||
      d.metadata?.payment_type !== "member_wallet" ||
      d.metadata?.organization_id !== session.organizationId ||
      d.metadata?.member_id !== session.memberId ||
      d.metadata?.intent_id !== intent.id
    )
      throw Error("Payment mismatch");
    const result = await settleVerifiedCheckout(
      d,
      session.organizationId,
      mode,
    );
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {
        error:
          "Payment could not be verified. Keep the reference and retry; do not pay again.",
      },
      { status: 409 },
    );
  }
}
