import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import { verifySubscriptionPayment } from "@/lib/subscription-billing";
export async function POST(request: Request) {
  try {
    const actor = await cooperativeActor();
    if (!actor)
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const { reference } = await request.json();
    if (typeof reference !== "string")
      return NextResponse.json(
        { error: "Payment reference required" },
        { status: 400 },
      );
    return NextResponse.json(
      await verifySubscriptionPayment(reference, actor.organizationId),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "Payment verification unavailable",
      },
      { status: 409 },
    );
  }
}
