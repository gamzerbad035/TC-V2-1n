import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import { paymentSettings, provider } from "@/lib/cooperative-wallet";
export async function GET() {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  try {
    const settings = await paymentSettings(actor.organizationId);
    return NextResponse.json({
      banks: await provider(
        "bank?currency=NGN&country=nigeria",
        settings.secret_key,
      ),
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Bank list unavailable. Check your cooperative’s Paystack configuration.",
      },
      { status: 503 },
    );
  }
}
