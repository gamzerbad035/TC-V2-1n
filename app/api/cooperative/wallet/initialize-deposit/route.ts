import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  operationInput,
  paymentSettings,
  provider,
} from "@/lib/cooperative-wallet";
import { siteUrl } from "@/lib/auth-input";
export async function POST(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  try {
    const parsed = operationInput.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 },
      );
    const b = parsed.data;
    if (b.amount < 100)
      return NextResponse.json(
        { error: "Minimum deposit is NGN 100" },
        { status: 400 },
      );
    const settings = await paymentSettings(actor.organizationId),
      reference = "TCDEP-" + b.requestId,
      db = createAdminClient();
    const { error } = await db
      .from("cooperative_payment_intents")
      .insert({
        id: b.requestId,
        organization_id: actor.organizationId,
        created_by: actor.userId,
        amount: b.amount,
        reference,
      });
    if (error)
      throw Error(
        "This payment request was already started. Check its status or start a new deposit.",
      );
    const data = await provider("transaction/initialize", settings.secret_key, {
      email: actor.email,
      amount: Math.round(b.amount * 100),
      currency: "NGN",
      reference,
      callback_url: await cooperativePortalUrl(actor.organizationId,"/auth/cooperative/wallet"),
      metadata: {
        organization_id: actor.organizationId,
        payment_type: "cooperative_wallet",
        intent_id: b.requestId,
      },
    });
    return NextResponse.json({
      authorization_url: data.authorization_url,
      reference,
    });
  } catch (e) {
    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : "Unable to initialize payment",
      },
      { status: 503 },
    );
  }
}
