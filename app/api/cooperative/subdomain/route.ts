import { NextResponse } from "next/server";
import { validCooperativeSubdomain } from "@/lib/cooperative-domain-policy";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name") || "";
  if (!validCooperativeSubdomain(name))
    return NextResponse.json(
      {
        available: false,
        error:
          "Choose 3–40 lowercase letters, numbers or hyphens, starting with a letter.",
      },
      { status: 400 },
    );
  if (!(await allowAuthRequest("portal-availability:" + name, 30)))
    return NextResponse.json(
      { error: "Please wait before checking this address again." },
      { status: 429 },
    );
  const { data, error } = await createAdminClient().rpc("cooperative_subdomain_available",{p_name:name});
  if (error)
    return NextResponse.json(
      { error: "Availability could not be checked. Please retry." },
      { status: 503 },
    );
  return NextResponse.json(
    { available: data === true, name },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
