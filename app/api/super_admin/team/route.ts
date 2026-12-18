import { platformActor } from "@/lib/console/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { createAdminClient } from "@/lib/supabase/server";
import { fail } from "@/lib/desk/server";
import { keys } from "@/lib/desk/policy";
import { manage, overview } from "@/lib/desk/team";
import { work } from "@/lib/desk/work";
async function handle(req: Request) {
  try {
    if (
      req.method === "POST" &&
      (!req.headers.get("origin") ||
        !hasSameRequestOrigin(req) ||
        req.headers.get("content-type")?.split(";")[0] !== "application/json")
    )
      return fail();
    const a = await platformActor();
    if (!a) return fail();
    const check = await createAdminClient()
      .from("super_admins")
      .select("id")
      .eq("user_id", a.userId)
      .eq("role", "super_admin")
      .eq("status", "active")
      .maybeSingle();
    if (!check.data) return fail();
    const owner = {
      id: a.userId,
      name: a.name || "Platform owner",
      email: a.email,
      permissions: keys,
    };
    if (new URL(req.url).searchParams.has("section"))
      return await work(req, owner, true);
    if (req.method === "GET") return await overview();
    return await manage(owner, await req.json().catch(() => null));
  } catch {
    return fail(
      "Could not update the support desk. Refresh and try again.",
      503,
    );
  }
}
export const GET = handle;
export const POST = handle;
