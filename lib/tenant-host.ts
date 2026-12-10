import { cache } from "react";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";
import {
  BASE_DOMAIN,
  tenantSubdomain,
  productionHost,
  localHost,
} from "@/lib/cooperative-domain-policy";
export class TenantHostError extends Error {
  constructor(
    message: string,
    public status = 404,
  ) {
    super(message);
  }
}
export async function currentHost(request?: Request) {
  return (
    request
      ? request.headers.get("host") || new URL(request.url).host
      : (await headers()).get("host") || ""
  ).toLowerCase();
}
export function normalizedAdminHost() {
  return (process.env.SUPER_ADMIN_HOST || "").trim().replace(/^['"]|['"]$/g, "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
}
export function platformHostAllowed(host: string) {
  return (
    host === normalizedAdminHost() ||
    localHost(host) ||
    (!productionHost(host) &&
      !host.endsWith(".vercel.app") &&
      process.env.NODE_ENV !== "production" &&
      !["production", "preview"].includes(process.env.VERCEL_ENV || ""))
  );
}
export function requiresTenantHost(host: string) {
  return (
    !localHost(host) &&
    (productionHost(host) ||
      host.endsWith(".vercel.app") ||
      (process.env.NODE_ENV === "production" && !!host) ||
      ["production", "preview"].includes(process.env.VERCEL_ENV || ""))
  );
}
export const resolveHostTenant = cache(async (host: string) => {
  if (!requiresTenantHost(host)) return null;
  const subdomain = tenantSubdomain(host);
  if (!subdomain)
    throw new TenantHostError("Use your cooperative's website to sign in.");
  const { data, error } = await createAdminClient()
    .from("organizations")
    .select(
      "id,name,cooperative_id,member_registration_id,portal_subdomain,status",
    )
    .eq("portal_subdomain", subdomain)
    .maybeSingle();
  if (error)
    throw new TenantHostError(
      "Cooperative access is temporarily unavailable. Please retry.",
      503,
    );
  if (!data) {
    const business = await createAdminClient().from("business_portals")
      .select("id,name,portal_subdomain,owner_id").eq("portal_subdomain",subdomain).maybeSingle();
    if (business.error) throw new TenantHostError("Business portal lookup unavailable.",503);
    if (business.data) return {...business.data,kind:"business" as const,cooperative_id:"",member_registration_id:undefined,status:"active"};
  }
  if (!data || !["active", "approved"].includes(data.status))
    throw new TenantHostError("This cooperative portal is not available.");
  return {...data,kind:"cooperative" as const} as {
    kind:"cooperative";
    id: string;
    name: string;
    cooperative_id: string;
    member_registration_id?: string;
    portal_subdomain: string;
    status: string;
  };
});
export async function requestTenant(request?: Request) {
  return resolveHostTenant(await currentHost(request));
}
export async function tenantMatchesOrganization(organizationId: string) {
  const tenant = await requestTenant();
  return !tenant || tenant.id === organizationId;
}
export async function requirePlatformHost(request?: Request) {
  if (!platformHostAllowed(await currentHost(request)))
    throw new TenantHostError("Not found");
}
export async function browserAccountHref(
  organizationId: string,
  portal: "member" | "staff" | "cooperative",
) {
  const host = await currentHost();
  const path =
    portal === "member"
      ? "/member/dashboard"
      : portal === "staff"
        ? "/staff/dashboard"
        : "/auth/cooperative";
  if (!requiresTenantHost(host)) return path;
  const { data, error } = await createAdminClient()
    .from("organizations")
    .select("portal_subdomain")
    .eq("id", organizationId)
    .maybeSingle();
  if (error || !data?.portal_subdomain)
    throw new TenantHostError(
      "Account portal is temporarily unavailable.",
      503,
    );
  return (
    "https://" +
    data.portal_subdomain +
    "." + BASE_DOMAIN +
    (portal === "cooperative" ? "/" : path)
  );
}
