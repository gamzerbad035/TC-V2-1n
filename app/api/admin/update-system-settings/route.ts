import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const settings = await req.json()

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    for (const [key, value] of Object.entries(settings)) {
      await supabase.from("system_settings").upsert(
        {
          setting_key: key,
          setting_value: value,
          setting_category: getCategoryForKey(key),
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "setting_key",
        },
      )
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error("System settings update error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

function getCategoryForKey(key: string): string {
  if (key.includes("password")) return "security"
  if (key.includes("subscription") || key.includes("renewal")) return "subscription"
  if (key.includes("ai_") || key.includes("predictive") || key.includes("smart")) return "smart_features"
  if (key.includes("notification") || key.includes("sync")) return "system"
  return "general"
}
