import { NextResponse } from "next/server";
import { staffOwner } from "@/lib/staff-owner";
import { staffAssessments } from "@/lib/staff-assessments";
import { z } from "zod";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const owner = await staffOwner();
    if (!owner)
      return NextResponse.json(
        { error: "Cooperative owner required." },
        { status: 403 },
      );
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success)
      return NextResponse.json({ error: "Invalid loan." }, { status: 400 });
    return NextResponse.json(
      { assessments: await staffAssessments(owner.organizationId, id) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Assessment history could not be loaded." },
      { status: 503 },
    );
  }
}
