import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/staff-access";
import { createAdminClient } from "@/lib/supabase/server";
import { requestMetadata } from "@/lib/console/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { z } from "zod";
import { staffAssessments } from "@/lib/staff-assessments";
export async function GET(request: Request) {
  try {
    const { session, denied } = await staffAccess("recommend");
    if (denied) return denied;
    const id = new URL(request.url).searchParams.get("loanId");
    if (!id || !z.string().uuid().safeParse(id).success)
      return NextResponse.json(
        { error: "Select a valid loan." },
        { status: 400 },
      );
    return NextResponse.json(
      {
        assessments: await staffAssessments(
          session!.organizationId,
          id,
          session!.staffDbId,
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Assessment history is unavailable." },
      { status: 503 },
    );
  }
}
const schema = z.object({
  requestId: z.string().uuid(),
  loanId: z.string().uuid(),
  recommendation: z.enum(["approve", "reject", "more_information"]),
  notes: z.string().trim().min(10).max(1000),
});
export async function POST(request: Request) {
  try {
    const { session, denied } = await staffAccess("recommend");
    if (denied) return denied;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        {
          error:
            "Choose a recommendation and provide 10–1000 characters explaining your assessment.",
        },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`staff-recommend:${session!.staffDbId}`, 30)))
      return NextResponse.json(
        { error: "Too many requests. Please wait." },
        { status: 429 },
      );
    const body = parsed.data;
    const r = await createAdminClient().rpc("submit_staff_loan_assessment", {
      p_id: body.requestId,
      p_org: session!.organizationId,
      p_staff: session!.staffDbId,
      p_version: session!.accessVersion || "",
      p_loan: body.loanId,
      p_recommendation: body.recommendation,
      p_notes: body.notes,
      p_meta: requestMetadata(request),
    });
    if (r.error)
      return NextResponse.json(
        {
          error:
            r.error.code === "P0001"
              ? r.error.message
              : "The recommendation could not be saved. Please retry.",
        },
        { status: r.error.code === "P0001" ? 409 : 503 },
      );
    return NextResponse.json({
      success: true,
      ...r.data,
      message: "Assessment saved for cooperative owner review.",
    });
  } catch {
    return NextResponse.json(
      { error: "The recommendation could not be saved. Please retry." },
      { status: 503 },
    );
  }
}
