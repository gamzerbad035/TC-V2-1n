import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const supabase = createAdminClient()
    const resolvedParams = await params

    const { data: cooperative, error } = await supabase
      .from("organizations")
      .select("id, name, slug, cooperative_id, status")
      .eq("slug", resolvedParams.slug).in("status", ["active", "approved"])
      .single()

    if (error || !cooperative) {
      return NextResponse.json({ error: "Cooperative not found" }, { status: 404 })
    }

    return NextResponse.json({ cooperative })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

