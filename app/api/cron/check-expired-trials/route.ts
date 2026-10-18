import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { sendEmail, emailTemplates } from "@/lib/email"

/**
 * Cron job to check and expire trial subscriptions
 * Runs daily via Vercel Cron
 * 
 * This endpoint:
 * 1. Finds all organizations with trial/active status that have expired
 * 2. Updates their status to "expired"
 * 3. Sends notification emails to admins
 * 4. Logs expiration events for auditing
 */

// Verify cron secret to prevent unauthorized access
const CRON_SECRET = process.env.CRON_SECRET

export async function GET(request: Request) {
  // Verify authorization
  const authHeader = request.headers.get("authorization")
  
  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    console.error("[v0] Unauthorized cron attempt")
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  console.log("[v0] Starting expired trial check cron job")
  const startTime = Date.now()
  
  try {
    const adminClient = createAdminClient()
    const now = new Date().toISOString()

    // Find all organizations with expired subscriptions that haven't been updated
    const { data: expiredOrgs, error: fetchError } = await adminClient
      .from("organizations")
      .select(`
        id,
        name,
        email,
        cooperative_id,
        subscription_status,
        subscription_plan,
        subscription_end_date,
        subscription_start_date
      `)
      .in("subscription_status", ["trial", "active"])
      .lt("subscription_end_date", now)
      .not("subscription_end_date", "is", null)

    if (fetchError) {
      console.error("[v0] Error fetching expired organizations:", fetchError)
      return NextResponse.json({ 
        error: "Failed to fetch organizations",
        details: fetchError.message 
      }, { status: 500 })
    }

    // Also find orgs with trial status but missing end date (data integrity issue)
    const { data: missingDateOrgs, error: missingDateError } = await adminClient
      .from("organizations")
      .select(`
        id,
        name,
        email,
        cooperative_id,
        subscription_status,
        subscription_plan,
        subscription_start_date
      `)
      .eq("subscription_status", "trial")
      .is("subscription_end_date", null)

    if (missingDateError) {
      console.error("[v0] Error fetching orgs with missing end date:", missingDateError)
    }

    const allExpiredOrgs = expiredOrgs || []
    const allMissingDateOrgs = missingDateOrgs || []
    
    console.log("[v0] Found expired organizations:", {
      expiredCount: allExpiredOrgs.length,
      missingEndDateCount: allMissingDateOrgs.length,
    })

    const results = {
      processed: 0,
      expired: 0,
      fixedMissingDate: 0,
      emailsSent: 0,
      errors: [] as string[],
    }

    // Process expired organizations
    for (const org of allExpiredOrgs) {
      try {
        // Update status to expired
        const { error: updateError } = await adminClient
          .from("organizations")
          .update({
            subscription_status: "expired",
            updated_at: now,
          })
          .eq("id", org.id)

        if (updateError) {
          results.errors.push(`Failed to update ${org.id}: ${updateError.message}`)
          continue
        }

        results.expired++
        results.processed++

        // Send expiration notification email
        if (org.email) {
          try {
            const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"
            await sendEmail({
              to: org.email,
              subject: `Your ${org.subscription_plan === "trial" ? "Trial" : "Subscription"} Has Expired - TrustCoop`,
              html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                  <h2 style="color: #1e3a5f;">Subscription Expired</h2>
                  <p>Hello,</p>
                  <p>Your ${org.subscription_plan === "trial" ? "free trial" : "subscription"} for <strong>${org.name}</strong> has expired.</p>
                  <p>To continue using TrustCoop and accessing your cooperative management features, please upgrade your subscription.</p>
                  <div style="margin: 30px 0;">
                    <a href="${siteUrl}/auth/cooperative/subscription" 
                       style="background-color: #1e3a5f; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px;">
                      Upgrade Now
                    </a>
                  </div>
                  <p style="color: #666;">
                    If you have any questions, please contact our support team.
                  </p>
                  <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;" />
                  <p style="color: #999; font-size: 12px;">
                    TrustCoop - Cooperative Management Platform
                  </p>
                </div>
              `,
              tags: [
                { name: "type", value: "subscription-expired" },
                { name: "cooperative", value: org.name },
              ],
            })
            results.emailsSent++
          } catch (emailError) {
            console.error("[v0] Failed to send expiration email:", emailError)
          }
        }

        console.log("[v0] Expired organization:", {
          id: org.id,
          name: org.name,
          cooperativeId: org.cooperative_id,
          plan: org.subscription_plan,
          endDate: org.subscription_end_date,
        })

      } catch (orgError) {
        results.errors.push(`Error processing ${org.id}: ${orgError}`)
      }
    }

    // Fix organizations with missing end dates (set trial end to 14 days from start or immediate expiry)
    for (const org of allMissingDateOrgs) {
      try {
        // Calculate what the end date should have been
        let calculatedEndDate: string
        
        if (org.subscription_start_date) {
          // 14-day trial from start date
          const startDate = new Date(org.subscription_start_date)
          startDate.setDate(startDate.getDate() + 14)
          calculatedEndDate = startDate.toISOString()
        } else {
          // No start date either - set to yesterday (immediately expired)
          const yesterday = new Date()
          yesterday.setDate(yesterday.getDate() - 1)
          calculatedEndDate = yesterday.toISOString()
        }

        // Determine if it should be expired
        const shouldBeExpired = new Date(calculatedEndDate) <= new Date()

        const { error: fixError } = await adminClient
          .from("organizations")
          .update({
            subscription_end_date: calculatedEndDate,
            subscription_status: shouldBeExpired ? "expired" : "trial",
            updated_at: now,
          })
          .eq("id", org.id)

        if (fixError) {
          results.errors.push(`Failed to fix missing date for ${org.id}: ${fixError.message}`)
          continue
        }

        results.fixedMissingDate++
        results.processed++
        
        if (shouldBeExpired) {
          results.expired++
        }

        console.log("[v0] Fixed organization with missing end date:", {
          id: org.id,
          name: org.name,
          calculatedEndDate,
          status: shouldBeExpired ? "expired" : "trial",
        })

      } catch (fixOrgError) {
        results.errors.push(`Error fixing ${org.id}: ${fixOrgError}`)
      }
    }

    const duration = Date.now() - startTime

    console.log("[v0] Expired trial check completed:", {
      ...results,
      duration: `${duration}ms`,
    })

    return NextResponse.json({
      success: true,
      message: "Trial expiration check completed",
      results,
      duration: `${duration}ms`,
      timestamp: now,
    })

  } catch (error) {
    console.error("[v0] Cron job error:", error)
    return NextResponse.json({
      error: "Cron job failed",
      details: error instanceof Error ? error.message : "Unknown error",
    }, { status: 500 })
  }
}

// Also support POST for manual triggering
export async function POST(request: Request) {
  return GET(request)
}

