import { NextResponse } from "next/server";
import { getBrowserAccount } from "@/lib/browser-account";
export async function GET() {
  try {
    const account = await getBrowserAccount();
    return NextResponse.json(
      {
        account: account ? { label: account.label, href: account.href } : null,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Session verification is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
