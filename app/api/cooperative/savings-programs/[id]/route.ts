import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const supabase = await createClient()
    const { id } = params

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin, error: orgAdminError } = await supabase
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    if (orgAdminError || !orgAdmin) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    // Get program details
    const { data: program, error: programError } = await supabase
      .from("cooperative_savings_programs")
      .select("*")
      .eq("id", id)
      .eq("organization_id", orgAdmin.organization_id)
      .single()

    if (programError || !program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 })
    }

    // Get enrollments
    const { data: enrollments } = await supabase
      .from("member_savings_enrollments")
      .select(`
        *,
        member:members(
          id,
          full_name,
          email,
          phone_number
        )
      `)
      .eq("program_id", id)
      .order("created_at", { ascending: false })

    return NextResponse.json({
      program,
      enrollments: enrollments || [],
      success: true,
    })
  } catch (error) {
    console.error("[v0] Savings program detail API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const supabase = await createClient()
    const { id } = params

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin, error: orgAdminError } = await supabase
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    if (orgAdminError || !orgAdmin) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    const body = await req.json()

    // Update the program
    const { data: program, error: updateError } = await supabase
      .from("cooperative_savings_programs")
      .update({
        ...body,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("organization_id", orgAdmin.organization_id)
      .select()
      .single()

    if (updateError) {
      console.error("[v0] Error updating program:", updateError)
      return NextResponse.json({ error: "Failed to update program" }, { status: 500 })
    }

    return NextResponse.json({
      program,
      message: "Program updated successfully",
      success: true,
    })
  } catch (error) {
    console.error("[v0] Savings program update API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const supabase = await createClient()
    const { id } = params

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin, error: orgAdminError } = await supabase
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    if (orgAdminError || !orgAdmin) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    // Check if program has active enrollments
    const { data: enrollments } = await supabase
      .from("member_savings_enrollments")
      .select("id")
      .eq("program_id", id)
      .eq("status", "active")

    if (enrollments && enrollments.length > 0) {
      return NextResponse.json(
        { error: "Cannot delete program with active enrollments. Close the program instead." },
        { status: 400 }
      )
    }

    // Delete the program (or mark as closed)
    const { error: deleteError } = await supabase
      .from("cooperative_savings_programs")
      .update({ status: "closed" })
      .eq("id", id)
      .eq("organization_id", orgAdmin.organization_id)

    if (deleteError) {
      console.error("[v0] Error deleting program:", deleteError)
      return NextResponse.json({ error: "Failed to delete program" }, { status: 500 })
    }

    return NextResponse.json({
      message: "Program closed successfully",
      success: true,
    })
  } catch (error) {
    console.error("[v0] Savings program delete API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
