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
  sanitizeFilename,
  type FieldMapping,
} from "@/lib/utils/export"

export const dynamic = "force-dynamic"
export const maxDuration = 60

type ExportType = "members" | "loans" | "transactions" | "summary"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  const { type } = await params
  const requestId = Math.random().toString(36).substring(7)
  console.log(`[Export ${requestId}] Starting ${type} export`)

  try {
    // 1. AUTHENTICATION
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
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
      return NextResponse.json(
        { error: "Only organization admins can export reports" },
        { status: 403 }
      )
    }

    const organizationId = orgAdmin.organization_id

    // 3. GET ORGANIZATION
    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single()

    if (orgError || !organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    // 4. ROUTE BY TYPE
    switch (type as ExportType) {
      case "members":
        return await exportMembers(supabase, organizationId, organization, requestId)
      case "loans":
        return await exportLoans(supabase, organizationId, organization, requestId)
      case "transactions":
        return await exportTransactions(supabase, organizationId, organization, requestId)
      case "summary":
        return await exportSummary(supabase, organizationId, organization, requestId, user.email)
      default:
        return NextResponse.json(
          { error: `Unknown export type: ${type}. Valid types: members, loans, transactions, summary` },
          { status: 400 }
        )
    }
  } catch (error) {
    console.error(`[Export] Unexpected error:`, error)
    const errorMessage = error instanceof Error ? error.message : "An unexpected error occurred"

    return NextResponse.json(
      {
        error: "Failed to export data",
        details: errorMessage,
        requestId,
      },
      { status: 500 }
    )
  }
}

async function exportMembers(supabase: any, organizationId: string, organization: any, requestId: string) {
  console.log(`[Export ${requestId}] Fetching members...`)

  try {
    const { data: members, error: membersError } = await supabase
      .from("members")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })

    if (membersError) {
      console.error(`[Export ${requestId}] Members fetch error:`, membersError)
      return NextResponse.json(
        { 
          error: "Failed to fetch members data",
          code: "FETCH_ERROR",
          details: membersError.message,
          requestId,
        }, 
        { status: 500 }
      )
    }

    const membersList = members || []

    // Validate
    const validation = validateExportData(membersList, 50000)
    if (!validation.valid) {
      console.warn(`[Export ${requestId}] Validation failed: ${validation.error}`)
      return NextResponse.json(
        { 
          error: validation.error,
          code: "VALIDATION_ERROR",
          requestId,
        }, 
        { status: 400 }
      )
    }

    // Format with explicit field mapping
    const membersExport = membersList.map((member: Record<string, any>) => ({
      member_id: member.member_id || "",
      full_name: member.full_name || "",
      email: member.email || "",
      phone: member.phone || "",
      status: member.status || "",
      account_balance: formatCurrencyForExport(member.account_balance),
      total_deposits: formatCurrencyForExport(member.total_deposits),
      joined_date: formatDateForExport(member.created_at),
    }))

    const headers = ["Member ID", "Full Name", "Email", "Phone", "Status", "Account Balance", "Total Deposits", "Joined Date"]
    
    // Explicit field mapping prevents bugs
    const fieldMapping: FieldMapping = {
      "Member ID": "member_id",
      "Full Name": "full_name",
      "Email": "email",
      "Phone": "phone",
      "Status": "status",
      "Account Balance": "account_balance",
      "Total Deposits": "total_deposits",
      "Joined Date": "joined_date",
    }

    const csvContent = generateExcelCSV(membersExport, headers, fieldMapping)

    const sanitizedOrgName = sanitizeFilename(organization.name)
    const filename = `${sanitizedOrgName}_Members`
    const exportResponse = createExportResponse(csvContent, filename, "excel")

    console.log(`[Export ${requestId}] Members export successful - ${membersList.length} records`)

    return new NextResponse(exportResponse.content, {
      headers: exportResponse.headers as HeadersInit,
    })
  } catch (error) {
    console.error(`[Export ${requestId}] Unexpected error in exportMembers:`, error)
    return NextResponse.json(
      {
        error: "Unexpected error during export",
        code: "EXPORT_ERROR",
        details: error instanceof Error ? error.message : "Unknown error",
        requestId,
      },
      { status: 500 }
    )
  }
}

async function exportLoans(supabase: any, organizationId: string, organization: any, requestId: string) {
  console.log(`[Export ${requestId}] Fetching loans...`)

  try {
    const { data: loans, error: loansError } = await supabase
      .from("loans")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })

    if (loansError) {
      console.error(`[Export ${requestId}] Loans fetch error:`, loansError)
      return NextResponse.json(
        { 
          error: "Failed to fetch loans data",
          code: "FETCH_ERROR",
          details: loansError.message,
          requestId,
        }, 
        { status: 500 }
      )
    }

    const loansList = loans || []

    // Validate
    const validation = validateExportData(loansList, 50000)
    if (!validation.valid) {
      console.warn(`[Export ${requestId}] Validation failed: ${validation.error}`)
      return NextResponse.json(
        { 
          error: validation.error,
          code: "VALIDATION_ERROR",
          requestId,
        }, 
        { status: 400 }
      )
    }

    // Format with explicit field mapping
    const loansExport = loansList.map((loan: Record<string, any>) => ({
      loan_id: loan.id || "",
      member_id: loan.member_id || "",
      amount: formatCurrencyForExport(loan.amount),
      interest_rate: loan.interest_rate ? `${loan.interest_rate}%` : "0%",
      duration_months: loan.duration_months || "",
      status: loan.status || "",
      disbursed_date: formatDateForExport(loan.created_at),
      due_date: formatDateForExport(loan.due_date),
      repayment_status: loan.repayment_status || "Not Started",
    }))

    const headers = [
      "Loan ID",
      "Member ID",
      "Amount",
      "Interest Rate",
      "Duration (Months)",
      "Status",
      "Disbursed Date",
      "Due Date",
      "Repayment Status",
    ]

    // Explicit field mapping
    const fieldMapping: FieldMapping = {
      "Loan ID": "loan_id",
      "Member ID": "member_id",
      "Amount": "amount",
      "Interest Rate": "interest_rate",
      "Duration (Months)": "duration_months",
      "Status": "status",
      "Disbursed Date": "disbursed_date",
      "Due Date": "due_date",
      "Repayment Status": "repayment_status",
    }

    const csvContent = generateExcelCSV(loansExport, headers, fieldMapping)

    const sanitizedOrgName = sanitizeFilename(organization.name)
    const filename = `${sanitizedOrgName}_Loans`
    const exportResponse = createExportResponse(csvContent, filename, "excel")

    console.log(`[Export ${requestId}] Loans export successful - ${loansList.length} records`)

    return new NextResponse(exportResponse.content, {
      headers: exportResponse.headers as HeadersInit,
    })
  } catch (error) {
    console.error(`[Export ${requestId}] Unexpected error in exportLoans:`, error)
    return NextResponse.json(
      {
        error: "Unexpected error during export",
        code: "EXPORT_ERROR",
        details: error instanceof Error ? error.message : "Unknown error",
        requestId,
      },
      { status: 500 }
    )
  }
}

async function exportTransactions(supabase: any, organizationId: string, organization: any, requestId: string) {
  console.log(`[Export ${requestId}] Fetching transactions...`)

  try {
    const { data: transactions, error: transactionsError } = await supabase
      .from("transactions")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(10000)

    if (transactionsError) {
      console.error(`[Export ${requestId}] Transactions fetch error:`, transactionsError)
      return NextResponse.json(
        { 
          error: "Failed to fetch transactions data",
          code: "FETCH_ERROR",
          details: transactionsError.message,
          requestId,
        }, 
        { status: 500 }
      )
    }

    const transactionsList = transactions || []

    // Validate
    const validation = validateExportData(transactionsList, 100000)
    if (!validation.valid) {
      console.warn(`[Export ${requestId}] Validation failed: ${validation.error}`)
      return NextResponse.json(
        { 
          error: validation.error,
          code: "VALIDATION_ERROR",
          requestId,
        }, 
        { status: 400 }
      )
    }

    // Format with explicit field mapping
    const transactionsExport = transactionsList.map((txn: Record<string, any>) => ({
      transaction_id: txn.id || "",
      member_id: txn.member_id || "",
      type: txn.transaction_type || "",
      amount: formatCurrencyForExport(txn.amount),
      status: txn.status || "",
      balance_after: formatCurrencyForExport(txn.balance_after),
      date: formatDateForExport(txn.created_at),
      description: txn.description || "",
    }))

    const headers = ["Transaction ID", "Member ID", "Type", "Amount", "Status", "Balance After", "Date", "Description"]
    
    // Explicit field mapping
    const fieldMapping: FieldMapping = {
      "Transaction ID": "transaction_id",
      "Member ID": "member_id",
      "Type": "type",
      "Amount": "amount",
      "Status": "status",
      "Balance After": "balance_after",
      "Date": "date",
      "Description": "description",
    }

    const csvContent = generateExcelCSV(transactionsExport, headers, fieldMapping)

    const sanitizedOrgName = sanitizeFilename(organization.name)
    const filename = `${sanitizedOrgName}_Transactions`
    const exportResponse = createExportResponse(csvContent, filename, "excel")

    console.log(`[Export ${requestId}] Transactions export successful - ${transactionsList.length} records`)

    return new NextResponse(exportResponse.content, {
      headers: exportResponse.headers as HeadersInit,
    })
  } catch (error) {
    console.error(`[Export ${requestId}] Unexpected error in exportTransactions:`, error)
    return NextResponse.json(
      {
        error: "Unexpected error during export",
        code: "EXPORT_ERROR",
        details: error instanceof Error ? error.message : "Unknown error",
        requestId,
      },
      { status: 500 }
    )
  }
}

async function exportSummary(
  supabase: any,
  organizationId: string,
  organization: any,
  requestId: string,
  userEmail?: string
) {
  console.log(`[Export ${requestId}] Generating summary report...`)

  try {
    const [
      { data: members, error: membersErr },
      { data: loans, error: loansErr },
      { data: transactions, error: transErr },
    ] = await Promise.all([
      supabase.from("members").select("*").eq("organization_id", organizationId),
      supabase.from("loans").select("*").eq("organization_id", organizationId),
      supabase.from("transactions").select("*").eq("organization_id", organizationId).limit(5000),
    ])

    // Check for errors
    if (membersErr || loansErr || transErr) {
      console.error(`[Export ${requestId}] Summary fetch error:`, { membersErr, loansErr, transErr })
      return NextResponse.json(
        { 
          error: "Failed to fetch summary data",
          code: "FETCH_ERROR",
          requestId,
        }, 
        { status: 500 }
      )
    }

  const membersList = members || []
  const loansList = loans || []
  const transactionsList = transactions || []

  // Calculate metrics
  const totalMembers = membersList.length
  const activeMembers = membersList.filter((m: Record<string, any>) => m.status === "active").length
  const totalLoans = loansList.length
  const activeLoans = loansList.filter((l: Record<string, any>) => l.status === "active").length
  const totalSavings = membersList.reduce((sum: number, m: Record<string, any>) => sum + (Number.parseFloat(m.account_balance) || 0), 0)
  const totalDeposits = transactionsList
    .filter((t: Record<string, any>) => t.transaction_type === "deposit" && t.status === "completed")
    .reduce((sum: number, t: Record<string, any>) => sum + (Number.parseFloat(t.amount) || 0), 0)
  const totalRepayments = transactionsList
    .filter((t: Record<string, any>) => t.transaction_type === "loan_repayment" && t.status === "completed")
    .reduce((sum: number, t: Record<string, any>) => sum + (Number.parseFloat(t.amount) || 0), 0)

  const summary = [
    {
      metric: "Organization Name",
      value: organization.name || "",
    },
    {
      metric: "Cooperative ID",
      value: organization.id || "",
    },
    {
      metric: "Report Generated",
      value: formatDateForExport(new Date()),
    },
    {
      metric: "Generated By",
      value: userEmail || "Unknown",
    },
    {
      metric: "",
      value: "",
    },
    {
      metric: "MEMBER STATISTICS",
      value: "",
    },
    {
      metric: "Total Members",
      value: totalMembers.toString(),
    },
    {
      metric: "Active Members",
      value: activeMembers.toString(),
    },
    {
      metric: "Total Savings",
      value: formatCurrencyForExport(totalSavings),
    },
    {
      metric: "",
      value: "",
    },
    {
      metric: "LOAN STATISTICS",
      value: "",
    },
    {
      metric: "Total Loans",
      value: totalLoans.toString(),
    },
    {
      metric: "Active Loans",
      value: activeLoans.toString(),
    },
    {
      metric: "Total Disbursed",
      value: formatCurrencyForExport(
        loansList.reduce((sum: number, l: Record<string, any>) => sum + (Number.parseFloat(l.amount) || 0), 0)
      ),
    },
    {
      metric: "",
      value: "",
    },
    {
      metric: "TRANSACTION STATISTICS",
      value: "",
    },
    {
      metric: "Total Transactions",
      value: transactionsList.length.toString(),
    },
    {
      metric: "Total Deposits",
      value: formatCurrencyForExport(totalDeposits),
    },
    {
      metric: "Total Repayments",
      value: formatCurrencyForExport(totalRepayments),
    },
  ]

  const headers = ["Metric", "Value"]
  
  // Explicit field mapping
  const fieldMapping: FieldMapping = {
    "Metric": "metric",
    "Value": "value",
  }

  const csvContent = generateExcelCSV(summary, headers, fieldMapping)

  const sanitizedOrgName = sanitizeFilename(organization.name)
  const filename = `${sanitizedOrgName}_Summary`
  const exportResponse = createExportResponse(csvContent, filename, "excel")

  console.log(`[Export ${requestId}] Summary export successful`)

  return new NextResponse(exportResponse.content, {
    headers: exportResponse.headers as HeadersInit,
  })
  } catch (error) {
    console.error(`[Export ${requestId}] Unexpected error in exportSummary:`, error)
    return NextResponse.json(
      {
        error: "Unexpected error during export",
        code: "EXPORT_ERROR",
        details: error instanceof Error ? error.message : "Unknown error",
        requestId,
      },
      { status: 500 }
    )
  }
}

