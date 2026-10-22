import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import { loadCooperativeNotices } from "@/lib/cooperative-notices";
export async function GET() {
  try {
    const actor = await cooperativeActor();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative sign-in required" },
        { status: 401 },
      );
    const data = await loadCooperativeNotices();
    return NextResponse.json(data, {
      status: data.failed ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Service notices are temporarily unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
