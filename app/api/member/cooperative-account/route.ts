import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { currentReceivingAccount } from "@/lib/cooperative-receiving-account";
export async function GET() {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json(
      { error: "Member sign in required" },
      { status: 401 },
    );
  try {
    const { account } = await currentReceivingAccount(session.organizationId);
    return NextResponse.json({ account }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Cooperative account unavailable" }, { status: 503 });
  }
}
