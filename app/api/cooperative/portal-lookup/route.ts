import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { validCooperativeSubdomain } from "@/lib/cooperative-domain-policy";
export async function GET(request: Request) {
  const id = (new URL(request.url).searchParams.get("id") || "")
    .trim()
    .toUpperCase();
  if (!/^COOP[A-Z0-9-]{3,40}$/.test(id))
    return NextResponse.json(
      { error: "Enter your Cooperative ID." },
      { status: 400 },
    );
  if (!(await allowAuthRequest("portal-lookup:" + id, 20)))
    return NextResponse.json(
      { error: "Please wait and retry." },
      { status: 429 },
    );
  const { data, error } = await createAdminClient()
    .from("organizations")
    .select("name,portal_subdomain,status")
    .eq("cooperative_id", id)
    .maybeSingle();
  if (error)
    return NextResponse.json(
      { error: "Portal lookup is temporarily unavailable." },
      { status: 503 },
    );
  if (
    !data ||
    !["active", "approved"].includes(data.status) ||
    !validCooperativeSubdomain(data.portal_subdomain)
  )
    return NextResponse.json(
      {
        error:
          "No active cooperative portal was found. Contact your cooperative or CoovantaOS support.",
      },
      { status: 404 },
    );
  return NextResponse.json(
    {
      name: data.name,
      url: `https://${data.portal_subdomain}.coovantaos.com.ng`,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
