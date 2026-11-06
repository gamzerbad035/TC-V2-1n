import { cooperativeWalletSnapshot } from "@/lib/cooperative-wallet-snapshot";
import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/staff-access";
export async function GET() {
  try {
    const { session, denied } = await staffAccess("reports");
    if (denied) return denied;
    const { wallet } = await cooperativeWalletSnapshot(session!.organizationId);
    return NextResponse.json(
      { wallet: { balance: wallet.balance } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Cooperative wallet unavailable." },
      { status: 503 },
    );
  }
}
