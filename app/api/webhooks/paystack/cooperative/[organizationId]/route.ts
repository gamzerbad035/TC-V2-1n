import { processBankWebhook } from "@/lib/paystack-bank-webhook";
import { NextResponse } from "next/server";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ organizationId: string }> },
) {
  const { organizationId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(organizationId))
    return NextResponse.json({ error: "Invalid integration" }, { status: 404 });
  return processBankWebhook(request, organizationId);
}
