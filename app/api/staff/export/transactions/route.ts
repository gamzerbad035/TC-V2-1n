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

    // Fetch all transactions with member details
    const { data: transactions, error } = await supabase
      .from("transactions")
      .select(`
        *,
        members(full_name, member_id, email),
        loans(loan_amount, status)
      `)
      .eq("organization_id", session.organizationId)
      .order("created_at", { ascending: false })
      .limit(10000)

    if (error) throw error

    // Generate CSV content
    const headers = [
      "Date",
      "Member Name",
      "Member ID",
      "Email",
      "Transaction Type",
      "Amount",
      "Balance Before",
      "Balance After",
      "Status",
      "Description",
      "Reference",
    ]
    
    const rows = transactions.map((txn) => [
      new Date(txn.created_at).toLocaleString(),
      txn.members?.full_name || "",
      txn.members?.member_id || "",
      txn.members?.email || "",
      txn.transaction_type || "",
      txn.amount || 0,
      txn.balance_before || 0,
      txn.balance_after || 0,
      txn.status || "",
      txn.description || "",
      txn.reference || "",
    ])

    const csvContent = [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")

    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="transactions-${Date.now()}.csv"`,
      },
    })
  } catch (error) {
    console.error("Export transactions error:", error)
    return NextResponse.json({ error: "Failed to export transactions" }, { status: 500 })
  }
}
