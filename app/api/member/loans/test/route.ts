import { type NextRequest, NextResponse } from "next/server"
import { getMemberSession } from "@/lib/member-auth"

export const dynamic = "force-dynamic"

// Simple test endpoint to verify loan API is reachable
export async function GET(request: NextRequest) {
  console.log("[v0] ========== LOAN TEST API ==========")
  console.log("[v0] Timestamp:", new Date().toISOString())
  
  try {
    console.log("[v0] Getting member session...")
    const session = await getMemberSession()
    
    if (!session) {
      console.log("[v0] No session found")
      return NextResponse.json({ 
        success: false, 
        error: "Not authenticated",
        timestamp: new Date().toISOString()
      }, { status: 401 })
    }
    
    console.log("[v0] Session found for:", session.email)
    
    return NextResponse.json({
      success: true,
      message: "Loan API is reachable and you are authenticated",
      session: {
        memberId: session.memberId,
        email: session.email,
        status: session.status,
        organizationId: session.organizationId,
        organizationName: session.organizationName,
      },
      timestamp: new Date().toISOString()
    })
    
  } catch (error) {
    console.error("[v0] Test endpoint error:", error)
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
      timestamp: new Date().toISOString()
    }, { status: 500 })
  }
}
