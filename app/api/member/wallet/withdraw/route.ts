import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
export async function POST() {
  if (!(await getMemberSession()))
    return NextResponse.json(
      { error: "Member login required" },
      { status: 401 },
    );
  return NextResponse.json(
    {
      error:
        "Member bank payouts are not available. Your wallet has not been debited. Contact your cooperative for a verified payout arrangement.",
    },
    { status: 409 },
  );
}
