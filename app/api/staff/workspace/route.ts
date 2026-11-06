import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/staff-access";
import {
  staffSections,
  staffWorkspace,
  type StaffSection,
} from "@/lib/staff-workspace";
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const section = params.get("section") || "overview";
    const page = Number(params.get("page") || 1);
    const status = params.get("loanStatus") || "all";
    if (
      ![
        "all",
        "pending",
        "approved",
        "rejected",
        "active",
        "disbursed",
        "defaulted",
        "completed",
      ].includes(status) ||
      !staffSections.includes(section as StaffSection) ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > 10000
    )
      return NextResponse.json(
        { error: "Choose a valid staff view and page." },
        { status: 400 },
      );
    const { session, denied } = await staffAccess(section as StaffSection);
    if (denied) return denied;
    return NextResponse.json(
      await staffWorkspace(
        session!,
        section as StaffSection,
        page,
        false,
        status,
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "This staff view could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}
