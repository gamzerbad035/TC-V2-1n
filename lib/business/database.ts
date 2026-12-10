import "server-only";
import { createClient } from "@supabase/supabase-js";

export function businessDatabaseConfigured() {
  return Boolean(
    process.env.BUSINESS_SUPABASE_URL &&
    process.env.BUSINESS_SUPABASE_SECRET_KEY,
  );
}

export function businessDatabase() {
  const url = process.env.BUSINESS_SUPABASE_URL,
    key = process.env.BUSINESS_SUPABASE_SECRET_KEY;
  if (!url || !key) throw Error("Business database is not configured.");
  if (
    new URL(url).origin ===
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
  )
    throw Error("Configure a separate Business Operations database.");
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
