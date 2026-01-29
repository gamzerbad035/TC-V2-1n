import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import {
  generateExcelCSV,
  createExportResponse,
  validateExportData,
  formatCurrencyForExport,
  formatDateForExport,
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

    if (orgAdminError || !orgAdmin) {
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

  const { data: members, error: membersError } = await supabase
    .from("members")
    .select("*")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })

  if (membersError) {
    console.error(`[Export ${requestId}] Members fetch error:`, membersError)
    return NextResponse.json({ error: "Failed to fetch members data" }, { status: 500 })
  }

  const membersList = members || []

  // Validate
  const validation = validateExportData(membersList, 50000)
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 })
  }

  // Format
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

  const headers = ["Member ID", "Full Name", "Email", "Phone", "Status", "Account Balance", "Total Deposits", "Joined Date"]
  const csvContent = generateExcelCSV(membersExport, headers)

  const filename = `${organization.name.replace(/\s+/g, "_")}_Members`
  const exportResponse = createExportResponse(csvContent, filename, "excel")

  console.log(`[Export ${requestId}] Members export successful - ${membersList.length} records`)

  return new NextResponse(exportResponse.content, {
    headers: exportResponse.headers as HeadersInit,
  })
}

async function exportLoans(supabase: any, organizationId: string, organization: any, requestId: string) {
  console.log(`[Export ${requestId}] Fetching loans...`)

  const { data: loans, error: loansError } = await supabase
    .from("loans")
    .select("*")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })

  if (loansError) {
    console.error(`[Export ${requestId}] Loans fetch error:`, loansError)
    return NextResponse.json({ error: "Failed to fetch loans data" }, { status: 500 })
  }

  const loansList = loans || []

  // Validate
  const validation = validateExportData(loansList, 50000)
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 })
  }

  // Format
  const loansExport = loansList.map((loan) => ({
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
  const csvContent = generateExcelCSV(loansExport, headers)

  const filename = `${organization.name.replace(/\s+/g, "_")}_Loans`
  const exportResponse = createExportResponse(csvContent, filename, "excel")

  console.log(`[Export ${requestId}] Loans export successful - ${loansList.length} records`)

  return new NextResponse(exportResponse.content, {
    headers: exportResponse.headers as HeadersInit,
  })
}

async function exportTransactions(supabase: any, organizationId: string, organization: any, requestId: string) {
  console.log(`[Export ${requestId}] Fetching transactions...`)

  const { data: transactions, error: transactionsError } = await supabase
    .from("transactions")
    .select("*")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(10000)

  if (transactionsError) {
    console.error(`[Export ${requestId}] Transactions fetch error:`, transactionsError)
    return NextResponse.json({ error: "Failed to fetch transactions data" }, { status: 500 })
  }

  const transactionsList = transactions || []

  // Validate
  const validation = validateExportData(transactionsList, 100000)
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 })
  }

  // Format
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

  const headers = ["Transaction ID", "Member ID", "Type", "Amount", "Status", "Balance After", "Date", "Description"]
  const csvContent = generateExcelCSV(transactionsExport, headers)

  const filename = `${organization.name.replace(/\s+/g, "_")}_Transactions`
  const exportResponse = createExportResponse(csvContent, filename, "excel")

  console.log(`[Export ${requestId}] Transactions export successful - ${transactionsList.length} records`)

  return new NextResponse(exportResponse.content, {
    headers: exportResponse.headers as HeadersInit,
  })
}

async function exportSummary(
  supabase: any,
  organizationId: string,
  organization: any,
  requestId: string,
  userEmail?: string
) {
  console.log(`[Export ${requestId}] Generating summary report...`)

  const [
    { data: members },
    { data: loans },
    { data: transactions },
  ] = await Promise.all([
    supabase.from("members").select("*").eq("organization_id", organizationId),
    supabase.from("loans").select("*").eq("organization_id", organizationId),
    supabase.from("transactions").select("*").eq("organization_id", organizationId).limit(5000),
  ])

  const membersList = members || []
  const loansList = loans || []
  const transactionsList = transactions || []

  // Calculate metrics
  const totalMembers = membersList.length
  const activeMembers = membersList.filter((m) => m.status === "active").length
  const totalLoans = loansList.length
  const activeLoans = loansList.filter((l) => l.status === "active").length
  const totalSavings = membersList.reduce((sum, m) => sum + (Number.parseFloat(m.account_balance) || 0), 0)
  const totalDeposits = transactionsList
    .filter((t) => t.transaction_type === "deposit" && t.status === "completed")
    .reduce((sum, t) => sum + (Number.parseFloat(t.amount) || 0), 0)
  const totalRepayments = transactionsList
    .filter((t) => t.transaction_type === "loan_repayment" && t.status === "completed")
    .reduce((sum, t) => sum + (Number.parseFloat(t.amount) || 0), 0)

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
        loansList.reduce((sum, l) => sum + (Number.parseFloat(l.amount) || 0), 0)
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
  const csvContent = generateExcelCSV(summary, headers)

  const filename = `${organization.name.replace(/\s+/g, "_")}_Summary`
  const exportResponse = createExportResponse(csvContent, filename, "excel")

  console.log(`[Export ${requestId}] Summary export successful`)

  return new NextResponse(exportResponse.content, {
    headers: exportResponse.headers as HeadersInit,
  })
}
