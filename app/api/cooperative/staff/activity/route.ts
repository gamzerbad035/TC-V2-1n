import {staffSubscriptionActive} from "@/lib/staff-permissions";
import { NextResponse } from "next/server";
import { staffOwner } from "@/lib/staff-owner";
import { staffWorkspace } from "@/lib/staff-workspace";
export async function GET(request: Request) {
  try {
    const actor = await staffOwner();
    if (!actor || !staffSubscriptionActive(actor.organization))
      return NextResponse.json(
        { error: "Cooperative owner required." },
        { status: 403 },
      );
    const page = Number(new URL(request.url).searchParams.get("page") || 1);
    if (!Number.isInteger(page) || page < 1 || page > 10000)
      return NextResponse.json({ error: "Invalid page." }, { status: 400 });
    const data = await staffWorkspace(
      {
        staffDbId: "",
        staffUserId: actor.userId,
        email: actor.email,
        fullName: actor.name,
        role: "admin",
        organizationId: actor.organizationId,
        organizationSlug: "",
        organizationName: actor.organization.name,
        expiresAt: 0,
      },
      "audit",
      page,
      true,
    );
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Staff activity could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}
