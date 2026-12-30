import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
import {
  moneyInput,
  paymentSettings,
  provider,
} from "@/lib/cooperative-wallet";
import { siteUrl } from "@/lib/auth-input";
export async function POST(request: Request) {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    const amount = moneyInput.parse((await request.json()).amount),
      db = createAdminClient(),
      id = randomUUID(),
      reference = "TCM-" + id;
    if (amount < 100) return NextResponse.json({error:"Minimum deposit is ₦100."},{status:400});
    const { data: member } = await db
      .from("members")
      .select("email,status")
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();
    if (member?.status !== "active" || !member.email)
      return NextResponse.json(
        { error: "Active member required" },
        { status: 403 },
      );
    const settings = await paymentSettings(session.organizationId);
    const { error } = await db.from("member_payment_intents").insert({
      id,
      organization_id: session.organizationId,
      member_id: session.memberId,
      amount,
      reference,
    });
    if (error) throw Error("Payment could not be prepared");
    const result = await provider(
      "transaction/initialize",
      settings.secret_key,
      {
        email: member.email,
        amount: Math.round(amount * 100),
        reference,
        currency: "NGN",
        callback_url: await cooperativePortalUrl(session.organizationId,"/member/wallet"),
        metadata: {
          payment_type: "member_wallet",
          organization_id: session.organizationId,
          member_id: session.memberId,
          intent_id: id,
        },
      },
    );
    return NextResponse.json({ authorization_url: result.authorization_url });
  } catch {
    return NextResponse.json(
      {
        error:
          "Could not start payment. Check the amount and ask your cooperative to verify its payment setup.",
      },
      { status: 400 },
    );
  }
}

