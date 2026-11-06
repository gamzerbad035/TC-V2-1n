import { staffCan } from "@/lib/staff-permissions";
import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/staff-access";
import { staffWorkspace, type StaffSection } from "@/lib/staff-workspace";
import { csvCell } from "@/lib/cooperative-plans";
export async function staffLegacyRead(
  request: Request,
  section: StaffSection,
  key: string,
  csv = false,
) {
  try {
    const { session, denied } = await staffAccess(section);
    if (denied) return denied;
    if (csv && !staffCan(session!.role, "reports"))
      return NextResponse.json(
        { error: "Your role does not include record exports." },
        { status: 403 },
      );
    const params = new URL(request.url).searchParams;
    const org = params.get("orgId") || params.get("org_id");
    if (org && org !== session!.organizationId)
      return NextResponse.json(
        { error: "Cooperative scope mismatch." },
        { status: 403 },
      );
    const page = Number(params.get("page") || 1);
    if (!Number.isInteger(page) || page < 1 || page > 10000)
      return NextResponse.json({ error: "Invalid page." }, { status: 400 });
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
      ].includes(status)
    )
      return NextResponse.json(
        { error: "Invalid loan status." },
        { status: 400 },
      );
    const result = await staffWorkspace(session!, section, page, false, status);
    if (csv && !result.canExport)
      return NextResponse.json(
        {
          error: "Upgrade to export this activity history.",
          upgradeRequired: true,
        },
        { status: 403 },
      );
    if (csv) {
      const rows = result.rows as Record<string, unknown>[];
      const headers =
        section === "audit"
          ? ["created_at", "actor_email", "event", "outcome", "ip_address"]
          : [
              "created_at",
              "reference_number",
              "description",
              "transaction_type",
              "amount",
              "status",
            ];
      const content = [
        headers.map(csvCell).join(","),
        ...rows.map((row) =>
          headers.map((field) => csvCell(row[field])).join(","),
        ),
      ].join("\n");
      return new NextResponse(content, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="staff-${section}-page-${page}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return NextResponse.json(
      {
        ...result,
        [key]: section === "overview" ? result.metrics : result.rows,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Records could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}
