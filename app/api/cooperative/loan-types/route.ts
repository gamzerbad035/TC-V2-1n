import { type NextRequest, NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"

export async function POST(request: NextRequest) {
  try {
    console.log("[v0] Loan type creation started")
    const adminClient = await createAdminClient()
    const body = await request.json()
    console.log("[v0] Request body received:", { ...body, organization_id: body.organizationId || body.organization_id })

    const { organizationId, organization_id, images, ...loanTypeData } = body
    const orgId = organizationId || organization_id

    if (!orgId) {
      console.log("[v0] Missing organization ID")
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    const insertData = {
      ...loanTypeData,
      organization_id: orgId,
    }

    console.log("[v0] Inserting loan type data:", insertData)

    const { data: loanType, error } = await adminClient.from("loan_types").insert(insertData).select().single()

    if (error) {
      console.error("[v0] Database error creating loan type:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    console.log("[v0] Loan type created successfully:", loanType.id)
    return NextResponse.json({ loanType })
  } catch (error: any) {
    console.error("[v0] POST loan-types error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const adminClient = await createAdminClient()

    const body = await request.json()
    const { id, organization_id, ...loanTypeData } = body

    const { data: loanType, error } = await adminClient
      .from("loan_types")
      .update({ ...loanTypeData, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ loanType })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")

    if (!id) {
      return NextResponse.json({ error: "Missing loan type ID" }, { status: 400 })
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { error } = await supabase.from("loan_types").delete().eq("id", id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const organizationId = searchParams.get("organizationId")

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    const adminClient = await createAdminClient()

    const { data: loanTypes, error } = await adminClient
      .from("loan_types")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching loan types:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ loanTypes: loanTypes || [] })
  } catch (error: any) {
    console.error("GET loan types error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
