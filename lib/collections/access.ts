import { financeHold } from "@/lib/cac-registration";
import { walletMode } from "@/lib/cooperative-wallet";
import { createAdminClient } from "@/lib/supabase/server";
import { cooperativeActor } from "@/lib/console/server";
import { getMemberSession } from "@/lib/member-auth";
import { staffOwner } from "@/lib/staff-owner";

export function reply(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export function sameOrigin(req: Request) {
  return (
    req.headers.get("content-type")?.startsWith("application/json") &&
    req.headers.get("origin") === new URL(req.url).origin
  );
}
export async function liveAllowed(org: string) {
  const { data, error } = await createAdminClient()
    .from("organizations")
    .select("status,registration_type,approved_by")
    .eq("id", org)
    .maybeSingle();
  return (
    !error &&
    !!data &&
    ["active", "approved"].includes(data.status) &&
    !financeHold(data) &&
    (await walletMode(org)) === "live" &&
    process.env.VERCEL_ENV === "production"
  );
}
export async function identify(scope: string | null) {
  if (scope === "member") {
    const m = await getMemberSession();
    if (!m || m.requirePasswordChange) return null;
    return {
      org: m.organizationId,
      actor: m.memberId,
      member: m.memberId,
      name: m.fullName,
      email: m.email,
      test: false,
    };
  }
  if (scope !== "owner" && scope !== "sandbox") return null;
  const a = scope === "sandbox" ? await staffOwner() : await cooperativeActor();
  return a
    ? {
        org: a.organizationId,
        actor: a.userId,
        member: null,
        name: a.name,
        email: a.email,
        test: scope === "sandbox",
      }
    : null;
}
