import {staffSubscriptionActive} from "@/lib/staff-permissions";
import { cooperativeActor } from "@/lib/console/server";
import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import {
  generateExcelCSV,
  createExportResponse,
  validateExportData,
  formatCurrencyForExport,
  formatDateForExport,
  sanitizeExportData,
} from "@/lib/utils/export"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: Request) {
  const requestId = Math.random().toString(36).substring(7)
  console.log(`[Export ${requestId}] Starting cooperative report export`)

  try {
    // 1. AUTHENTICATION CHECK
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      console.log(`[Export ${requestId}] Unauthorized - No user`)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // 2. GET ORGANIZATION ACCESS
    const { data: orgAdmin, error: orgAdminError } = await supabase
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    const actor = await cooperativeActor()
    if (orgAdminError || !orgAdmin || !actor || actor.organizationId !== orgAdmin.organization_id || !staffSubscriptionActive(actor.organization)) {
      console.log(`[Export ${requestId}] User is not an organization admin`)
      return NextResponse.json(
        { error: "Only organization admins can export reports" },
        { status: 403 }
      )
    }

    const organizationId = orgAdmin.organization_id

    // 3. GET ORGANIZATION DETAILS
    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single()

    if (orgError || !organization) {
      console.log(`[Export ${requestId}] Organization not found`)
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    console.log(`[Export ${requestId}] Exporting for organization: ${organization.name}`)

    // 4. FETCH ALL REQUIRED DATA IN PARALLEL
    console.log(`[Export ${requestId}] Fetching data...`)
    const [
      { data: members, error: membersError },
      { data: loans, error: loansError },
      { data: transactions, error: transactionsError },
      { data: systemLogs, error: logsError },
    ] = await Promise.all([
      supabase
        .from("members")
        .select("*")
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false }),
      supabase
        .from("loans")
        .select("*")
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false }),
      supabase
        .from("transactions")
        .select("*")
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false })
        .limit(5000), // Limit transactions for performance
      supabase
        .from("system_activity_logs")
        .select("*")
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false })
        .limit(1000), // Limit logs
    ])

    // 5. ERROR HANDLING FOR DATA FETCHES
    if (membersError || loansError || transactionsError || logsError) {
      console.error(`[Export ${requestId}] Data fetch errors:`, {
        membersError,
        loansError,
        transactionsError,
        logsError,
      })
      return NextResponse.json(
        { error: "Failed to fetch organization data. Please try again." },
        { status: 500 }
      )
    }

    // 6. VALIDATE DATA
    const membersList = members || []
    const loansList = loans || []
    const transactionsList = transactions || []
    const logsList = systemLogs || []

    console.log(`[Export ${requestId}] Data fetched - Members: ${membersList.length}, Loans: ${loansList.length}, Transactions: ${transactionsList.length}`)

    // 7. PREPARE EXPORT DATA WITH FORMATTING
    const now = new Date().toISOString()
    const exportSummary = {
      cooperative_name: organization.name,
      cooperative_id: organization.id,
      export_date: formatDateForExport(now),
      exported_by: user.email || "Unknown",
    }

    // Format Members Data
    const membersExport = membersList.map((member) => ({
      member_id: member.member_id || "",
      full_name: member.full_name || "",
      email: member.email || "",
      phone: member.phone || "",
      status: member.status || "",
      account_balance: formatCurrencyForExport(member.account_balance),
      total_deposits: formatCurrencyForExport(member.total_deposits),
      joined_date: formatDateForExport(member.created_at),
    }))

    // Validate members export
    const membersValidation = validateExportData(membersExport, 50000)
    if (!membersValidation.valid) {
      console.error(`[Export ${requestId}] Members export validation failed: ${membersValidation.error}`)
      return NextResponse.json({ error: membersValidation.error }, { status: 400 })
    }

    // Format Loans Data
    const loansExport = loansList.map((loan) => ({
      loan_id: loan.id || "",
      member_name: loan.member_id || "",
      amount: formatCurrencyForExport(loan.amount),
      interest_rate: loan.interest_rate ? `${loan.interest_rate}%` : "0%",
      duration_months: loan.duration_months || "",
      status: loan.status || "",
      disbursed_date: formatDateForExport(loan.created_at),
      due_date: formatDateForExport(loan.due_date),
      repayment_status: loan.repayment_status || "Not Started",
    }))

    // Validate loans export
    const loansValidation = validateExportData(loansExport, 50000)
    if (!loansValidation.valid) {
      console.error(`[Export ${requestId}] Loans export validation failed: ${loansValidation.error}`)
      return NextResponse.json({ error: loansValidation.error }, { status: 400 })
    }

    // Format Transactions Data
    const transactionsExport = transactionsList.map((txn) => ({
      transaction_id: txn.id || "",
      member_id: txn.member_id || "",
      type: txn.transaction_type || "",
      amount: formatCurrencyForExport(txn.amount),
      status: txn.status || "",
      balance_after: formatCurrencyForExport(txn.balance_after),
      date: formatDateForExport(txn.created_at),
      description: txn.description || "",
    }))

    // Validate transactions export
    const transactionsValidation = validateExportData(transactionsExport, 100000)
    if (!transactionsValidation.valid) {
      console.error(`[Export ${requestId}] Transactions export validation failed: ${transactionsValidation.error}`)
      return NextResponse.json({ error: transactionsValidation.error }, { status: 400 })
    }

    // 8. GENERATE CSV CONTENT
    console.log(`[Export ${requestId}] Generating CSV content...`)

    const memberHeaders = [
      "Member ID",
      "Full Name",
      "Email",
      "Phone",
      "Status",
      "Account Balance",
      "Total Deposits",
      "Joined Date",
    ]

    const loanHeaders = [
      "Loan ID",
      "Member Name",
      "Amount",
      "Interest Rate",
      "Duration (Months)",
      "Status",
      "Disbursed Date",
      "Due Date",
      "Repayment Status",
    ]

    const transactionHeaders = [
      "Transaction ID",
      "Member ID",
      "Type",
      "Amount",
      "Status",
      "Balance After",
      "Date",
      "Description",
    ]

    // Create summary section
    const summarySection = `COOPERATIVE REPORT EXPORT
Organization: ${exportSummary.cooperative_name}
Cooperative ID: ${exportSummary.cooperative_id}
Export Date: ${exportSummary.export_date}
Exported By: ${exportSummary.exported_by}

REPORT SUMMARY
Total Members: ${membersList.length}
Active Members: ${membersList.filter((m) => m.status === "active").length}
Total Loans: ${loansList.length}
Active Loans: ${loansList.filter((l) => l.status === "active").length}
Total Transactions: ${transactionsList.length}

---

`

    // Generate individual sections
    const memberHeaders_str = memberHeaders.map((h) => `"${h}"`).join(",")
    const membersData = membersExport
      .map((row) => memberHeaders.map((h) => `"${row[h.toLowerCase().replace(/\s+/g, "_") as keyof typeof row] || ""}"`).join(","))
      .join("\n")

    const loanHeaders_str = loanHeaders.map((h) => `"${h}"`).join(",")
    const loansData = loansExport
      .map((row) => loanHeaders.map((h) => `"${row[h.toLowerCase().replace(/\s+/g, "_") as keyof typeof row] || ""}"`).join(","))
      .join("\n")

    const transactionHeaders_str = transactionHeaders.map((h) => `"${h}"`).join(",")
    const transactionsData = transactionsExport
      .map((row) => transactionHeaders.map((h) => `"${row[h.toLowerCase().replace(/\s+/g, "_") as keyof typeof row] || ""}"`).join(","))
      .join("\n")

    // Combine all sections
    const fullCsv =
      `\uFEFF${summarySection}MEMBERS\n${memberHeaders_str}\n${membersData}\n\nLOANS\n${loanHeaders_str}\n${loansData}\n\nTRANSACTIONS\n${transactionHeaders_str}\n${transactionsData}`.trim()

    // 9. CREATE RESPONSE
    const filename = `${organization.name.replace(/\s+/g, "_")}_Report`
    const exportResponse = createExportResponse(fullCsv, filename, "excel")

    console.log(`[Export ${requestId}] Export successful - File: ${exportResponse.headers["Content-Disposition"]}`)

    // 10. LOG EXPORT ACTIVITY
    try {
      await supabase.from("system_activity_logs").insert({
        organization_id: organizationId,
        user_id: user.id,
        actor_name: user.email || "Unknown",
        action: "export_cooperative_report",
        entity_type: "report",
        entity_id: requestId,
        details: {
          members_count: membersList.length,
          loans_count: loansList.length,
          transactions_count: transactionsList.length,
          export_timestamp: now,
        },
        ip_address: request.headers.get("x-forwarded-for") || "unknown",
      })
    } catch (logError) {
      console.warn(`[Export ${requestId}] Failed to log export activity:`, logError)
      // Don't fail the export if logging fails
    }

    return new NextResponse(exportResponse.content, {
      headers: exportResponse.headers as HeadersInit,
    })
  } catch (error) {
    console.error(`[Export] Unexpected error:`, error)
    const errorMessage = error instanceof Error ? error.message : "An unexpected error occurred"

    return NextResponse.json(
      {
        error: "Failed to export cooperative report",
        details: errorMessage,
        requestId,
      },
      { status: 500 }
    )
  }
}

