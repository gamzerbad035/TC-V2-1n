import { createAdminClient } from "@/lib/supabase/admin";
import { beforePublicLaunch } from "@/lib/public-launch";

export function publicMode(flags: {countdown_enabled: boolean; maintenance_enabled: boolean}, env:string|undefined, now:number) {
  if (env !== "production") return "open";
  if (flags.maintenance_enabled) return "maintenance";
  return flags.countdown_enabled && beforePublicLaunch(env,now) ? "countdown" : "open";
}

export async function siteMode(now = Date.now()) {
  if (process.env.VERCEL_ENV !== "production") return "open";
  try {
    const { data,error } = await createAdminClient().from("console_settings")
      .select("countdown_enabled,maintenance_enabled").eq("singleton",true).single();
    if (!error && data) return publicMode(data,process.env.VERCEL_ENV,now);
  } catch { /* Keep sign-in, tracking and callbacks available during an outage. */ }
  return "maintenance";
}
