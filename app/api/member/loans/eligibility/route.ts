import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export const dynamic = "force-dynamic"

interface EligibilityCheck {
  passed: boolean
  reason?: string
  value?: any
  required?: any
}

interface EligibilityResult {
  isEligible: boolean
  eligibilityScore: number
  maxEligibleAmount: number
  recommendedAmount: number
  checks: {
    membershipDuration: EligibilityCheck
    savingsBalance: EligibilityCheck
    contributionsUpToDate: EligibilityCheck
    activeLoans: EligibilityCheck
    creditHistory: EligibilityCheck
    age: EligibilityCheck
  }
  failedChecks: string[]
  warnings: string[]
}

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { loanTypeId, requestedAmount, requestedDuration } = body

    if (!loanTypeId) {
      return NextResponse.json({ error: "Loan type is required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get member details
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Get loan type details
    const { data: loanType, error: loanTypeError } = await supabase
      .from("loan_types")
      .select("*")
      .eq("id", loanTypeId)
      .eq("organization_id", member.organization_id)
      .single()

    if (loanTypeError || !loanType) {
      return NextResponse.json({ error: "Invalid loan type" }, { status: 400 })
    }

    // Get eligibility rules (create default if not exists)
    let { data: rules } = await supabase
      .from("loan_eligibility_rules")
      .select("*")
      .eq("organization_id", member.organization_id)
      .eq("loan_type_id", loanTypeId)
      .eq("is_active", true)
      .single()

    // Use default rules if none exist
    if (!rules) {
      rules = {
        minimum_membership_months: 6,
        minimum_savings_balance: 50000,
        savings_to_loan_ratio: 0.5,
        require_contributions_up_to_date: true,
        maximum_outstanding_contributions: 0,
        allow_multiple_loans: false,
        maximum_active_loans: 1,
        check_previous_defaults: true,
        maximum_defaults_allowed: 0,
        guarantors_required: 1,
        guarantor_must_be_member: true,
        age_restriction_min: 18,
        max_loan_multiplier: 3.0,
        max_loan_based_on: 'savings'
      }
    }

    // Initialize result
    const result: EligibilityResult = {
      isEligible: true,
      eligibilityScore: 100,
      maxEligibleAmount: 0,
      recommendedAmount: 0,
      checks: {
        membershipDuration: { passed: true },
        savingsBalance: { passed: true },
        contributionsUpToDate: { passed: true },
        activeLoans: { passed: true },
        creditHistory: { passed: true },
        age: { passed: true }
      },
      failedChecks: [],
      warnings: []
    }

    let checksTotal = 0
    let checksPassed = 0

    // 1. Check membership duration
    checksTotal++
    const joinDate = new Date(member.date_joined || member.created_at)
    const membershipMonths = Math.floor((Date.now() - joinDate.getTime()) / (1000 * 60 * 60 * 24 * 30))
    
    if (membershipMonths >= rules.minimum_membership_months) {
      checksPassed++
      result.checks.membershipDuration = {
        passed: true,
        value: membershipMonths,
        required: rules.minimum_membership_months
      }
    } else {
      result.isEligible = false
      result.checks.membershipDuration = {
        passed: false,
        value: membershipMonths,
        required: rules.minimum_membership_months,
        reason: `Minimum membership duration is ${rules.minimum_membership_months} months. You have ${membershipMonths} months.`
      }
      result.failedChecks.push(`Membership duration: ${membershipMonths}/${rules.minimum_membership_months} months`)
    }

    // 2. Check savings balance
    checksTotal++
    const { data: wallet } = await supabase
      .from("member_wallets")
      .select("balance")
      .eq("member_id", member.id)
      .single()

    const savingsBalance = Number(wallet?.balance || 0)

    if (savingsBalance >= rules.minimum_savings_balance) {
      checksPassed++
      result.checks.savingsBalance = {
        passed: true,
        value: savingsBalance,
        required: rules.minimum_savings_balance
      }
    } else {
      result.isEligible = false
      result.checks.savingsBalance = {
        passed: false,
        value: savingsBalance,
        required: rules.minimum_savings_balance,
        reason: `Minimum savings balance is ₦${rules.minimum_savings_balance.toLocaleString()}. You have ₦${savingsBalance.toLocaleString()}.`
      }
      result.failedChecks.push(`Insufficient savings: ₦${savingsBalance.toLocaleString()} / ₦${rules.minimum_savings_balance.toLocaleString()}`)
    }

    // 3. Check active loans
    checksTotal++
    const { data: activeLoans } = await supabase
      .from("loans")
      .select("id, loan_amount, balance")
      .eq("member_id", member.id)
      .in("status", ["pending", "approved", "disbursed", "active"])

    const activeLoanCount = activeLoans?.length || 0
    const totalOutstanding = activeLoans?.reduce((sum, loan) => sum + Number(loan.balance || 0), 0) || 0

    if (activeLoanCount <= rules.maximum_active_loans) {
      checksPassed++
      result.checks.activeLoans = {
        passed: true,
        value: activeLoanCount,
        required: rules.maximum_active_loans
      }
    } else {
      result.isEligible = false
      result.checks.activeLoans = {
        passed: false,
        value: activeLoanCount,
        required: rules.maximum_active_loans,
        reason: `Maximum ${rules.maximum_active_loans} active loan(s) allowed. You have ${activeLoanCount}.`
      }
      result.failedChecks.push(`Too many active loans: ${activeLoanCount}`)
    }

    // 4. Check contributions (simplified - check if any exist)
    checksTotal++
    if (rules.require_contributions_up_to_date) {
      const { data: contributions } = await supabase
        .from("contributions")
        .select("amount")
        .eq("member_id", member.id)
        .gte("contribution_date", new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString())

      if (contributions && contributions.length > 0) {
        checksPassed++
        result.checks.contributionsUpToDate = { passed: true }
      } else {
        result.warnings.push("No recent contributions found in the last 90 days")
        result.checks.contributionsUpToDate = {
          passed: true, // Don't fail, just warn
          reason: "No recent contributions, but not blocking"
        }
        checksPassed++
      }
    } else {
      checksPassed++
      result.checks.contributionsUpToDate = { passed: true }
    }

    // 5. Check credit history (check for defaults/rejected loans)
    checksTotal++
    if (rules.check_previous_defaults) {
      const { data: defaultedLoans } = await supabase
        .from("loans")
        .select("id")
        .eq("member_id", member.id)
        .eq("status", "defaulted")

      const defaultCount = defaultedLoans?.length || 0

      if (defaultCount <= rules.maximum_defaults_allowed) {
        checksPassed++
        result.checks.creditHistory = {
          passed: true,
          value: defaultCount,
          required: rules.maximum_defaults_allowed
        }
      } else {
        result.isEligible = false
        result.checks.creditHistory = {
          passed: false,
          value: defaultCount,
          required: rules.maximum_defaults_allowed,
          reason: `You have ${defaultCount} defaulted loan(s). Clean credit history required.`
        }
        result.failedChecks.push(`Previous defaults: ${defaultCount}`)
      }
    } else {
      checksPassed++
      result.checks.creditHistory = { passed: true }
    }

    // 6. Check age
    checksTotal++
    if (member.date_of_birth) {
      const birthDate = new Date(member.date_of_birth)
      const age = Math.floor((Date.now() - birthDate.getTime()) / (1000 * 60 * 60 * 24 * 365))

      if (age >= rules.age_restriction_min) {
        checksPassed++
        result.checks.age = {
          passed: true,
          value: age,
          required: rules.age_restriction_min
        }
      } else {
        result.isEligible = false
        result.checks.age = {
          passed: false,
          value: age,
          required: rules.age_restriction_min,
          reason: `Minimum age is ${rules.age_restriction_min} years.`
        }
        result.failedChecks.push(`Age requirement not met: ${age} years`)
      }
    } else {
      checksPassed++
      result.checks.age = { passed: true }
    }

    // Calculate eligibility score
    result.eligibilityScore = Math.round((checksPassed / checksTotal) * 100)

    // Calculate maximum eligible amount
    const savingsMultiplier = rules.savings_to_loan_ratio || 0.5
    const maxBasedOnSavings = savingsBalance / savingsMultiplier // e.g., 0.5 = can borrow 2x savings
    const maxBasedOnIncome = member.monthly_income ? Number(member.monthly_income) * rules.max_loan_multiplier : 0
    
    result.maxEligibleAmount = Math.min(
      maxBasedOnSavings,
      maxBasedOnIncome || maxBasedOnSavings,
      loanType.max_amount,
      totalOutstanding > 0 ? maxBasedOnSavings - totalOutstanding : maxBasedOnSavings
    )

    // Recommended amount (conservative estimate)
    result.recommendedAmount = Math.floor(result.maxEligibleAmount * 0.7)

    // Validate requested amount if provided
    if (requestedAmount && result.isEligible) {
      if (requestedAmount > result.maxEligibleAmount) {
        result.warnings.push(
          `Requested amount (₦${Number(requestedAmount).toLocaleString()}) exceeds maximum eligible amount (₦${result.maxEligibleAmount.toLocaleString()})`
        )
      }
    }

    // Log the eligibility check
    await supabase.from("loan_eligibility_checks").insert({
      member_id: member.id,
      organization_id: member.organization_id,
      loan_type_id: loanTypeId,
      requested_amount: requestedAmount,
      requested_duration: requestedDuration,
      is_eligible: result.isEligible,
      eligibility_score: result.eligibilityScore,
      checks_passed: JSON.stringify(Object.entries(result.checks).filter(([_, check]) => check.passed).map(([key]) => key)),
      checks_failed: JSON.stringify(result.failedChecks),
      membership_duration_months: membershipMonths,
      current_savings_balance: savingsBalance,
      active_loans_count: activeLoanCount,
      total_outstanding_amount: totalOutstanding,
      max_eligible_amount: result.maxEligibleAmount,
      recommended_amount: result.recommendedAmount
    })

    return NextResponse.json({
      ...result,
      memberName: member.full_name,
      loanTypeName: loanType.name
    })

  } catch (error) {
    console.error("Eligibility check error:", error)
    return NextResponse.json(
      { error: "Failed to check eligibility", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
