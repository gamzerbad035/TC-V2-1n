import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
export async function GET(request: NextRequest) {
  const token_hash = request.nextUrl.searchParams.get("token_hash")
  if (!token_hash) return NextResponse.redirect(new URL("/auth/login?verification=invalid", request.url))
  const supabase = await createClient()
  const recovery = request.nextUrl.searchParams.get("type") === "recovery"
  const { error } = await supabase.auth.verifyOtp({ token_hash, type: recovery ? "recovery" : "magiclink" })
  if (!error && recovery) return NextResponse.redirect(new URL("/auth/reset-password", request.url))
  if (!error) await supabase.auth.signOut()
  return NextResponse.redirect(new URL(error ? "/auth/login?verification=invalid" : "/auth/login?verification=success", request.url))
}
