import {hasSameRequestOrigin} from "@/lib/request-origin"
import {enrolment} from "@/lib/enrolment"
import { provider } from "@/lib/cooperative-wallet";
import { NextResponse } from "next/server";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { ensureCooperativeAccount } from "@/lib/cooperative-account-setup";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    if(!request.headers.get("origin")||!hasSameRequestOrigin(request)||process.env.VERCEL_ENV==="preview")return NextResponse.json({error:"Open the Administrative portal."},{status:403});
    const actor = await platformActor();
    if (!actor)
      return NextResponse.json(
        { error: "Platform administrator required" },
        { status: 403 },
      );
    const { id } = await context.params;
    if (!/^[a-f0-9-]{36}$/i.test(id))
      return NextResponse.json(
        { error: "Invalid cooperative" },
        { status: 400 },
      );
    const body = await request.json();
    if (
      typeof body.reason !== "string" ||
      body.reason.trim().length < 10 ||
      body.reason.length > 1000
    )
      return NextResponse.json(
        { error: "Add a support reason (10–1000 characters)." },
        { status: 400 },
      );
    const db = createAdminClient();
    const { data: org, error: orgError } = await db
      .from("organizations")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (orgError) throw orgError;
    if (!org)
      return NextResponse.json(
        { error: "Cooperative not found" },
        { status: 404 },
      );
    if(!["configure","retry"].includes(body.action))
      return NextResponse.json({error:"Choose a payment action."},{status:400});
    const policy=await enrolment(id)
    if(!policy?.approved||policy.request==="own"||(!policy.managed&&(policy.request!=="managed"||policy.checkout||policy.paystack)))return NextResponse.json({error:"An approved cooperative must request managed setup first. Reconcile any active merchant connection before switching."},{status:409})
    if(body.action==="retry"&&!policy.managed)return NextResponse.json({error:"Configure managed payments first."},{status:409})
    if (body.action !== "retry") {
      const { public_key, secret_key, is_enabled } = body;
      if (
        !/^pk_(live|test)_[a-zA-Z0-9]+$/.test(public_key || "") ||
        typeof is_enabled !== "boolean" ||
        (secret_key !== undefined &&
          !/^sk_(live|test)_[a-zA-Z0-9]+$/.test(secret_key))
      )
        return NextResponse.json(
          { error: "Enter valid Paystack settings." },
          { status: 400 },
        );
      const { data: old, error } = await db
        .from("paystack_settings")
        .select("id,secret_key")
        .eq("organization_id", id)
        .maybeSingle();
      if (error) throw error;
      const secret = secret_key;
      if (!secret || public_key.split("_")[1] !== secret.split("_")[1])
        return NextResponse.json(
          { error: "A matching secret key is required." },
          { status: 400 },
        );
      if (old?.secret_key && old.secret_key !== secret) {
        const { data: account, error } = await db
          .from("cooperative_receiving_accounts")
          .select("id,mode")
          .eq("mode", "live")
          .eq("organization_id", id)
          .maybeSingle();
        if (error) throw error;
        if (account)
          return NextResponse.json(
            {
              error:
                "A receiving account is already linked. Merchant changes require reconciliation before replacing credentials.",
            },
            { status: 409 },
          );
      }
      try {
        await provider("customer?perPage=1", secret);
      } catch {
        return NextResponse.json(
          {
            error:
              "Paystack could not validate this connection. Check the secret key and try again.",
          },
          { status: 400 },
        );
      }
      const values = {
        organization_id: id,
        public_key,
        secret_key: secret,
        is_enabled,
        is_active: is_enabled,
        managed_by_platform: true,
        updated_at: new Date().toISOString(),
      };
      const saved = old
        ? await db.from("paystack_settings").update(values).eq("id", old.id)
        : await db.from("paystack_settings").insert(values);
      if (saved.error) throw saved.error;
      if(is_enabled&&secret.startsWith("sk_live_")){
       const cleared=await db.from("enrolment_settings").update({request_kind:null,requested_by:null,requested_at:null}).eq("organization_id",id).eq("request_kind","managed")
       if(cleared.error)throw cleared.error
      }
    }
    if (body.authorized === true) {
      const saved = await db
        .from("organizations")
        .update({ receiving_account_consent: true })
        .eq("id", id);
      if (saved.error) throw saved.error;
    }
    const audited = await recordAdminEvent(
      request,
      { ...actor, organizationId: id },
      "payment.platform_configuration",
      "success",
      {
        action: body.action === "retry" ? "retry" : "configure",
        reason: body.reason.trim(),
      },
    );
    if (!audited)
      return NextResponse.json(
        {
          error:
            "Configuration saved, but audit logging is unavailable. Check status before retrying.",
        },
        { status: 503 },
      );
    const setup = body.action === "retry" || body.authorized === true
      ? await ensureCooperativeAccount(id)
      : { status: "unchanged" };
    return NextResponse.json({ success: true, setup });
  } catch {
    return NextResponse.json(
      {
        error:
          "Payment setup could not be completed. Check saved status before retrying.",
      },
      { status: 503 },
    );
  }
}
