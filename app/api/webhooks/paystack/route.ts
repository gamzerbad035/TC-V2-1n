import { processBankWebhook } from "@/lib/paystack-bank-webhook";
import { subscriptionWebhook } from "@/lib/subscription-webhook";
export async function POST(request: Request) {
  try {
    const event = await request.clone().json();
    if (
      ["cooperative_subscription", "pos_signup"].includes(
        event.data?.metadata?.payment_type,
      )
    )
      return subscriptionWebhook(request);
  } catch {}
  return processBankWebhook(request);
}
