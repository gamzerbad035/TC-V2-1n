import {enrolment,blocked} from "@/lib/enrolment";
import { requestTenant } from "@/lib/tenant-host";
import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function GET(request: NextRequest) {
  try {
    const tenant=await requestTenant(request);
    const { searchParams } = new URL(request.url)
    const registrationId = searchParams.get("registration_id")
    const cooperativeId = searchParams.get("cooperativeId")

    if (!registrationId && !cooperativeId) {
      return NextResponse.json({ 
        error: "Registration ID or Cooperative ID required",
        debugInfo: {
          timestamp: new Date().toISOString(),
          missingParams: true
        }
      }, { status: 400 })
    }

    const supabase = createAdminClient()

    let organization
    let error
    let lookupMethod = ""

    if (registrationId) {
      // Normalize: trim whitespace, convert to uppercase for consistency
      const normalizedRegId = registrationId.trim().toUpperCase()
      
      // Validate format: should be REG followed by 6 digits
      if (!/^REG\d{6}$/.test(normalizedRegId)) {
        return NextResponse.json({ 
          error: "Invalid registration ID format. Expected format: REG######",
          debugInfo: {
            timestamp: new Date().toISOString(),
            receivedFormat: registrationId,
            expectedFormat: "REG######"
          }
        }, { status: 400 })
      }

      lookupMethod = "registration_id"
      
      // Lookup by member_registration_id (preferred for member signup)
      const result = await supabase
        .from("organizations")
        .select("id, name, slug, cooperative_id, member_registration_id, status, subscription_status, subscription_end_date")
        .eq("member_registration_id", normalizedRegId)
        .maybeSingle()
      
      organization = result.data
      error = result.error

      if (!organization) {
        // Log failed lookup for debugging
        console.error("[v0] Registration lookup failed", {
          method: "member_registration_id",
          registrationId: normalizedRegId,
          timestamp: new Date().toISOString()
        })
      }
    } else if (cooperativeId) {
      // Fallback to cooperative_id (admin login) - also normalize
      const normalizedCoopId = cooperativeId.trim().toUpperCase()
      
      lookupMethod = "cooperative_id"
      
      const result = await supabase
        .from("organizations")
        .select("id, name, slug, cooperative_id, member_registration_id, status, subscription_status, subscription_end_date")
        .eq("cooperative_id", normalizedCoopId)
        .maybeSingle()
      
      organization = result.data
      error = result.error

      if (!organization) {
        console.error("[v0] Cooperative lookup failed", {
          method: "cooperative_id",
          cooperativeId: normalizedCoopId,
          timestamp: new Date().toISOString()
        })
      }
    }

    if (error) {
      console.error("[v0] Database lookup error", {
        lookupMethod,
        error: error.message,
        timestamp: new Date().toISOString()
      })
      return NextResponse.json({ 
        error: "Database lookup failed",
        debugInfo: {
          timestamp: new Date().toISOString(),
          lookupMethod
        }
      }, { status: 500 })
    }

    if (!organization || (tenant && organization.id !== tenant.id)) {
      return NextResponse.json({ 
        error: "Organization not found. Please verify the registration link is correct.",
        debugInfo: {
          timestamp: new Date().toISOString(),
          lookupMethod,
          hint: "Check that the registration link contains a valid registration ID (REG######)"
        }
      }, { status: 404 })
    }

    // Check organization status
    if (organization.status !== "active" && organization.status !== "approved") {
      return NextResponse.json({ 
        error: `This cooperative's registration is currently ${organization.status}. Please contact the administrator.`,
        debugInfo: {
          timestamp: new Date().toISOString(),
          orgStatus: organization.status,
          hint: "Only active or approved cooperatives can accept new member registrations"
        }
      }, { status: 403 })
    }

    // Check subscription status
    if (!["active", "trial"].includes(organization.subscription_status) || (organization.subscription_end_date && new Date(organization.subscription_end_date) <= new Date())) {
      return NextResponse.json({ 
        error: "This cooperative's subscription is not active. Please contact the administrator.",
        debugInfo: {
          timestamp: new Date().toISOString(),
          subscriptionStatus: organization.subscription_status,
          hint: "Subscription payment may be required"
        }
      }, { status: 403 })
    }

    const terms=registrationId?await enrolment(organization.id):null
    if(registrationId&&!terms?.ready)return NextResponse.json({error:blocked},{status:409})
    return NextResponse.json({
      success: true,
      organization: {
        collectBvn:!!terms?.bvn,
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        cooperative_id: organization.cooperative_id,
        member_registration_id: organization.member_registration_id,
      },
      debugInfo: {
        timestamp: new Date().toISOString(),
        lookupMethod
      }
    })
  } catch (error) {
    console.error("[v0] Verify cooperative error:", error)
    return NextResponse.json({ 
      error: "An unexpected error occurred during verification",
      debugInfo: {
        timestamp: new Date().toISOString(),
        errorType: error instanceof Error ? error.message : "Unknown"
      }
    }, { status: 500 })
  }
}

