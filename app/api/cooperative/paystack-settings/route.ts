import {enrolment} from "@/lib/enrolment"
import { financeHold } from "@/lib/cac-registration";
import { createHash } from "node:crypto";
import { provider } from "@/lib/cooperative-wallet";
import { recordAdminEvent } from "@/lib/console/server";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { staffOwner } from "@/lib/staff-owner";
export async function GET() {
  const session = await staffOwner();
  if(!session) return NextResponse.json({error:"Only a cooperative owner can manage payment settings."},{status:403});
  const { data, error } = await createAdminClient()
    .from("paystack_settings")
    .select("public_key, secret_key, is_enabled, managed_by_platform, updated_at")
    .eq("organization_id", session.organizationId)
    .maybeSingle();
  if (error)
    return NextResponse.json(
      { error: "Unable to load payment settings" },
      { status: 503 },
    );
  const link = data && !data.managed_by_platform ? await createAdminClient()
    .from("cooperative_receiving_accounts").select("mode,status")
    .eq("organization_id", session.organizationId).eq("mode","live").maybeSingle() : null;
  if (link?.error) return NextResponse.json({error:"Account status unavailable."},{status:503});
  return NextResponse.json({
    settings: data
      ? {
          public_key: data.managed_by_platform ? "" : data.public_key,
          managed_by_platform: data.managed_by_platform,
          is_enabled: data.is_enabled,
          has_secret_key: !!data.secret_key,
          live_link: link?.data?.status ?? null,
          revision: data.updated_at,
        }
      : null,
  }, {headers: {"Cache-Control":"private, no-store"}});
}
export async function POST(request: Request) {
  const session = await staffOwner();
  if(!session) return NextResponse.json({error:"Only a cooperative owner can manage payment settings."},{status:403});
  const { public_key, secret_key, is_enabled, managed_by_platform, revision, confirm_mode } =
    (await request.json().catch(() => null)) || {};
  if(managed_by_platform!==undefined)
    return NextResponse.json({error:"Payment management is assigned by CoovantaOS."},{status:403});
  if (
    typeof public_key !== "string" ||
    !/^pk_(test|live)_[a-zA-Z0-9]+$/.test(public_key) ||
    typeof is_enabled !== "boolean" ||
    (secret_key !== undefined &&
      (typeof secret_key !== "string" ||
        !/^sk_(test|live)_[a-zA-Z0-9]+$/.test(secret_key)))
  )
    return NextResponse.json(
      { error: "Invalid payment settings" },
      { status: 400 },
    );
  if (secret_key && public_key.split("_")[1] !== secret_key.split("_")[1])
    return NextResponse.json(
      { error: "Public and secret keys must use the same mode" },
      { status: 400 },
    );
  const admin = createAdminClient();
  const policy=await enrolment(session.organizationId);
  if(!policy?.approved||policy.managed||policy.request==="managed")return NextResponse.json({error:"Check administrative approval and payment management status."},{status:403});
  if (is_enabled && public_key.startsWith("pk_live_")) {
    const { data: org, error } = await admin
      .from("organizations")
      .select("registration_type,status,approved_by")
      .eq("id", session.organizationId)
      .maybeSingle();
    if (error || !org || financeHold(org))
      return NextResponse.json(
        {
          error:
            "Complete cooperative verification before configuring live payments.",
        },
        { status: 403 },
      );
  }
  const { data: existing, error: lookupError } = await admin
    .from("paystack_settings")
    .select("id, public_key, secret_key, managed_by_platform, updated_at")
    .eq("organization_id", session.organizationId)
    .maybeSingle();
  if(lookupError) return NextResponse.json({error:"Payment settings could not be verified."},{status:503});
  if (existing?.managed_by_platform)
    return NextResponse.json(
      {
        error:
          "This payment connection is managed by CoovantaOS. Contact support for changes.",
      },
      { status: 403 },
    );
  if (is_enabled && !secret_key && !existing?.secret_key)
    return NextResponse.json(
      { error: "Add a secret key before enabling payments" },
      { status: 400 },
    );
  const effectiveSecret = secret_key || existing?.secret_key;
  if (
    effectiveSecret &&
    public_key.split("_")[1] !== effectiveSecret.split("_")[1]
  )
    return NextResponse.json(
      { error: "Provide a matching secret key when changing test/live mode" },
      { status: 400 },
    );
  if (!existing && !secret_key)
    return NextResponse.json(
      {
        error: "Add a secret key when configuring Paystack for the first time",
      },
      { status: 400 },
    );
  if (revision !== undefined && revision !== (existing?.updated_at ?? null))
    return NextResponse.json({error:"Settings changed in another session. Reload Payment before saving."},{status:409});
  const mode = public_key.split("_")[1];
  const switching = existing && existing.public_key?.split("_")[1] !== mode;
  const changed = !existing || public_key !== existing.public_key || effectiveSecret !== existing.secret_key;
  if (changed && existing) {
    const linked = (environment: string) => admin.from("cooperative_receiving_accounts")
      .select("mode,status,key_fingerprint,lease_until").eq("organization_id", session.organizationId)
      .eq("mode", environment).maybeSingle();
    const live = await linked("live");
    if (live.error) return NextResponse.json({error:"Unable to verify Paystack ownership. Please reload."},{status:503});
    if (live.data)
      return NextResponse.json({error:"Live bank transfers are linked to this Paystack connection. Ask Account support to reconcile them before changing keys."},{status:409});
    const test = await linked("test");
    if (test.error) return NextResponse.json({error:"Could not check the test setup. Please reload."},{status:503});
    if (test.data && Date.parse(test.data.lease_until || "") > Date.now())
      return NextResponse.json({error:"Test setup is running. Wait three minutes and refresh."},{status:409});
    if (test.data && mode === "test" &&
        (!switching || test.data.key_fingerprint !== createHash("sha256").update(effectiveSecret).digest("hex")))
      return NextResponse.json({error:"Use the original test credentials for this cooperative’s test bank setup, or contact Account support."},{status:409});
    if (public_key !== existing.public_key && !secret_key)
      return NextResponse.json({error:"Enter the matching secret for the new public key."},{status:400});
    if (switching && confirm_mode !== mode)
      return NextResponse.json({error:"Confirm the wallet mode change before saving."},{status:409});
  }
  if (changed && effectiveSecret) {
    try {
      await provider("customer?perPage=1", effectiveSecret);
    } catch {
      return NextResponse.json({error:"Could not validate the Paystack secret. Check the merchant, mode and API access, then retry. Your saved settings are unchanged."},{status:400});
    }
  }
  const values = {
    public_key,
    ...(secret_key ? { secret_key } : {}),
    is_enabled,
    is_active: is_enabled,
    updated_at: new Date().toISOString(),
  };
  const update = existing ? admin.from("paystack_settings").update(values)
    .eq("id",existing.id).eq("organization_id",session.organizationId).eq("managed_by_platform",false) : null;
  const result = update && existing
    ? await (existing.updated_at ? update.eq("updated_at",existing.updated_at) : update.is("updated_at",null))
      .select("id,updated_at").maybeSingle()
    : await admin.from("paystack_settings").insert({...values,organization_id:session.organizationId}).select("id,updated_at").single();
  if (result.error?.message === "Reconcile dedicated member accounts before changing keys.")
    return NextResponse.json({error:"Member account numbers use this Paystack connection. Contact Account support to reconcile them before changing keys."},{status:409});
  if (result.error?.code === "P0001")
    return NextResponse.json({error:"The payment connection is reserved. Reload and check the shared account before changing keys."},{status:409});
  if (result.error)
    return NextResponse.json(
      { error: "Unable to save payment settings" },
      { status: 503 },
    );
  if(existing&&!result.data)
    return NextResponse.json({error:"Payment settings changed. Reload before saving again."},{status:409});
  await recordAdminEvent(
    request,
    {
      userId: session.userId,
      email: session.email,
      kind: "cooperative",
      organizationId: session.organizationId,
    },
    "payment.settings_updated",
    "success",
    { enabled: is_enabled, mode: public_key.split("_")[1] },
  );
  return NextResponse.json({ success: true, revision: result.data?.updated_at });
}
