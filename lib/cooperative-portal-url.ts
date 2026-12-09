import { createAdminClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/auth-input";
import {
  BASE_DOMAIN,
  productionHost,
  validCooperativeSubdomain,
} from "@/lib/cooperative-domain-policy";
import { portalHref } from "@/lib/portal-domains";
export async function cooperativePortalUrl(
  organizationId: string,
  path: string,
) {
  const base = siteUrl();
  if (!productionHost(new URL(base).host)) return new URL(path, base).href;
  const { data, error } = await createAdminClient()
    .from("organizations")
    .select("portal_subdomain")
    .eq("id", organizationId)
    .maybeSingle();
  if (error || !validCooperativeSubdomain(data?.portal_subdomain))
    throw Error("Cooperative website address unavailable. Please retry.");
  const origin = "https://" + data.portal_subdomain + "." + BASE_DOMAIN;
  return new URL(portalHref(path, origin), origin).href;
}
export async function memberAccountActionUrl(memberId: string, path: string) {
  const base = siteUrl();
  if (!productionHost(new URL(base).host)) return new URL(path, base).href;
  const { data, error } = await createAdminClient()
    .from("members")
    .select("organization_id")
    .eq("id", memberId)
    .maybeSingle();
  if (error || !data?.organization_id)
    throw Error("Member cooperative unavailable.");
  return cooperativePortalUrl(data.organization_id, path);
}
