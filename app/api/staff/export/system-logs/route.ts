import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getStaffSession } from "@/lib/staff-auth"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const session = await getStaffSession()

    if (!session || session.role !== "auditor") {
      return NextResponse.json({ error: "Unauthorized - Auditor access only" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Fetch all system logs
    const { data: logs, error } = await supabase
      .from("system_logs")
      .select("*")
      .eq("organization_id", session.organizationId)
      .order("created_at", { ascending: false })
      .limit(10000)

    if (error) throw error

    // Generate CSV content
    const headers = ["Date", "User Type", "User ID", "Action", "Entity Type", "Entity ID", "Details", "IP Address"]
    const rows = logs.map((log) => [
      new Date(log.created_at).toLocaleString(),
      log.user_type || "",
      log.user_id || "",
      log.action || "",
      log.entity_type || "",
      log.entity_id || "",
      log.details || "",
      log.ip_address || "",
    ])

    const csvContent = [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")

    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="system-logs-${Date.now()}.csv"`,
      },
    })
  } catch (error) {
    console.error("Export system logs error:", error)
    return NextResponse.json({ error: "Failed to export system logs" }, { status: 500 })
  }
}
