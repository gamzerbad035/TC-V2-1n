import { supabaseCookieOptions } from "@/lib/portal-domains"
import { createBrowserClient } from "@supabase/ssr"

export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {cookieOptions: supabaseCookieOptions(typeof window === "undefined" ? "" : window.location.host)})
}
