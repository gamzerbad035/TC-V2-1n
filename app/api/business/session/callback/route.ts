import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  BASE_DOMAIN,
  localHost,
  tenantSubdomain,
} from "@/lib/cooperative-domain-policy";
export async function GET(req: Request) {
  const host = req.headers.get("host")?.toLowerCase() ?? "";
  if (
    !(
      localHost(host) ||
      [BASE_DOMAIN, "www." + BASE_DOMAIN].includes(host) ||
      tenantSubdomain(host)
    )
  )
    return new Response("Unknown portal", { status: 404 });
  const path = tenantSubdomain(host) ? "/business/login" : "/start-business";
  const url = new URL(path, (localHost(host) ? "http://" : "https://") + host);
  const code = new URL(req.url).searchParams.get("code");
  if (
    !code ||
    (await (await createClient()).auth.exchangeCodeForSession(code)).error
  )
    url.searchParams.set("expired", "1");
  return NextResponse.redirect(url);
}
