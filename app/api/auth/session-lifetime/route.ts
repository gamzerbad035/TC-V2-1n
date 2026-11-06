import { NextResponse } from "next/server";
import { portalSession, type SessionPortal } from "@/lib/portal-session";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const portal = new URL(request.url).searchParams.get("portal");
  if (!["member", "staff", "platform", "cooperative"].includes(portal || ""))
    return NextResponse.json({ error: "Invalid account" }, { status: 400 });
  const session = await portalSession(portal as SessionPortal);
  return NextResponse.json(
    { expiresAt: session?.expiresAt ?? null, serverTime: Date.now() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
