import { clearAuthCookie } from "@/lib/auth-cookie-options";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
export async function signOutBrowser() {
  const { error } = await (
    await createClient()
  ).auth.signOut({ scope: "local" });
  if (error && error.name !== "AuthSessionMissingError")
    throw Error("Sign out could not complete. Please retry.");
  const jar = await cookies();
  for (const name of [
    "member_session",
    "trustcoop_registration",
    "trustcoop_registration_email",
    "staff_session",
    "super_admin_session",
    "cooperative_id_login",
    "user_session",
  ])
    await clearAuthCookie(jar, name);
}
