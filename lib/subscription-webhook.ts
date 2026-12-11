import { NextResponse } from "next/server";
import { validPaystackSignature } from "@/lib/paystack-signature";
import {
  platformBillingKey,
  verifySubscriptionPayment,
} from "@/lib/subscription-billing";
import { settlePosPayment } from "@/lib/business/signup-payment";
export async function subscriptionWebhook(request: Request) {
  try {
    const raw = await request.text(),
      key = platformBillingKey();
    if (
      !validPaystackSignature(
        raw,
        request.headers.get("x-paystack-signature"),
        key,
      )
    )
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    const event = JSON.parse(raw);
    if (
      event.event === "charge.success" &&
      event.data?.metadata?.payment_type === "pos_signup"
    ) {
      await settlePosPayment(event.data.reference);
      return NextResponse.json({ received: true });
    }
    if (
      event.event !== "charge.success" ||
      event.data?.metadata?.payment_type !== "cooperative_subscription"
    )
      return NextResponse.json({ received: true });
    await verifySubscriptionPayment(event.data.reference);
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json(
      { error: "Subscription notification could not be reconciled" },
      { status: 503 },
    );
  }
}
