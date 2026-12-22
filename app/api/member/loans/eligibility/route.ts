import { loanMessage } from "@/lib/loan-messages";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { NextResponse } from "next/server";
export async function POST(request: Request) {
  try {
    const session = await getMemberSession();
    if (!session)
      return NextResponse.json(
        { error: "Sign in to continue." },
        { status: 401 },
      );
    const { loanTypeId, requestedAmount, requestedDuration } =
      await request.json();
    const amount = Number(requestedAmount),
      months = Number(requestedDuration);
    if (
      !loanTypeId ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isInteger(months) ||
      months < 1
    )
      return NextResponse.json(
        { error: "Choose a loan type, amount and term." },
        { status: 400 },
      );
    const { data, error } = await createAdminClient().rpc(
      "loan_qualification",
      {
        p_org: session.organizationId,
        p_member: session.memberId,
        p_product: loanTypeId,
        p_amount: amount,
        p_months: months,
        p_except: null,
      },
    );
    if (error || !data)
      return NextResponse.json(
        {
          error:
            error?.code === "P0001"
              ? loanMessage(error.message)
              : "Eligibility could not be verified.",
        },
        { status: 409 },
      );
    const eligibility = {
      ...data,
      failedChecks: (data.failedChecks ?? []).map(loanMessage),
    };
    return NextResponse.json({ ...eligibility, eligibility });
  } catch {
    return NextResponse.json(
      { error: "Could not check eligibility. Try again." },
      { status: 503 },
    );
  }
}
