import { NextResponse } from "next/server";
import { platformActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { validCooperativeSubdomain } from "@/lib/cooperative-domain-policy";
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await platformActor();
    if (!actor)
      return NextResponse.json(
        { error: "Platform administrator with MFA required" },
        { status: 403 },
      );
    const { id } = await context.params;
    const body = await request.json().catch(()=>null);
    if (
      !/^[a-f0-9-]{36}$/i.test(id) ||
      !validCooperativeSubdomain(body?.subdomain) ||
      typeof body.previous !== "string" || body.previous === body.subdomain ||
      typeof body.reason !== "string" ||
      body.reason.trim().length < 10 ||
      body.reason.length > 1000
    )
      return NextResponse.json(
        {
          error:
            "Confirm the current subdomain, enter a new address and provide a reason of 10–1000 characters.",
        },
        { status: 400 },
      );
    const db = createAdminClient();
    const current = await db.from("organizations").select("portal_subdomain").eq("id",id).maybeSingle();
    if(current.error) throw current.error;
    if(!current.data?.portal_subdomain || current.data.portal_subdomain !== body.previous)
      return NextResponse.json({error:"The current address does not match. Refresh and review the latest details."},{status:409});
    const { data, error } = await db.rpc(
      "update_cooperative_subdomain",
      {
        p_org: id,
        p_actor: actor.userId,
        p_subdomain: body.subdomain,
        p_reason: body.reason.trim(),
      },
    );
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "23505"
              ? "That address is already reserved."
              : "The cooperative address could not be updated.",
        },
        { status: error.code === "23505" ? 409 : 503 },
      );
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "The cooperative address could not be updated." },
      { status: 503 },
    );
  }
}
