import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/staff-auth";
export async function POST() {
  const session = await getStaffSession();
  if (!session)
    return NextResponse.json(
      { error: "Staff sign-in required." },
      { status: 401 },
    );
  return NextResponse.json(
    {
      error:
        "Staff cannot debit member wallets or disburse loans through this legacy endpoint. Members must authorize repayment from their own wallet; owners review loan funding separately.",
    },
    { status: 409 },
  );
}
