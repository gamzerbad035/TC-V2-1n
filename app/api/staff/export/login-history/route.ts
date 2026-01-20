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

    // Fetch all login history
    const { data: logins, error } = await supabase
      .from("login_history")
      .select("*")
      .eq("organization_id", session.organizationId)
      .order("login_at", { ascending: false })
      .limit(10000)

    if (error) throw error

    // Generate CSV content
    const headers = ["Date", "User Type", "User Email", "IP Address", "User Agent", "Status"]
    const rows = logins.map((login) => [
      new Date(login.login_at).toLocaleString(),
      login.user_type || "",
      login.user_email || "",
      login.ip_address || "",
      login.user_agent || "",
      login.login_status || "",
    ])

    const csvContent = [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")

    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="login-history-${Date.now()}.csv"`,
      },
    })
  } catch (error) {
    console.error("Export login history error:", error)
    return NextResponse.json({ error: "Failed to export login history" }, { status: 500 })
  }
}
