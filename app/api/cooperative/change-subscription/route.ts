import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import {
  createSubscriptionQuote,
  startSubscriptionCheckout,
} from "@/lib/subscription-billing";
import { allowAuthRequest } from "@/lib/auth-actions";
export async function POST(request: Request) {
  try {
    const actor = await cooperativeActor();
    if (!actor)
      return NextResponse.json(
        { error: "Sign in with your Cooperative ID" },
        { status: 401 },
      );
    if(!actor.isOwner) return NextResponse.json({error:"Only a cooperative owner can change the subscription."},{status:403});
    const body = await request.json();
    if (body.organizationId && body.organizationId !== actor.organizationId)
      return NextResponse.json(
        { error: "Organization mismatch" },
        { status: 403 },
      );
    if (!(await allowAuthRequest("billing:" + actor.userId, 30)))
      return NextResponse.json(
        { error: "Too many payment requests. Retry shortly." },
        { status: 429 },
      );
    if (body.action === "checkout" && typeof body.invoiceId === "string")
      return NextResponse.json(
        await startSubscriptionCheckout(actor, body.invoiceId),
      );
    if (body.action === "quote" && typeof body.newPlan === "string")
      return NextResponse.json({
        quote: await createSubscriptionQuote(
          actor,
          body.newPlan,
          "subscription",
          body.promoCode,
        ),
      });
    return NextResponse.json(
      { error: "Choose a plan and review its payment quote before checkout" },
      { status: 400 },
    );
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "Subscription checkout unavailable",
      },
      { status: 409 },
    );
  }
}
