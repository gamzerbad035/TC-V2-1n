import { processBankWebhook } from "@/lib/paystack-bank-webhook";
export async function POST(request: Request) {
  return processBankWebhook(request);
}
