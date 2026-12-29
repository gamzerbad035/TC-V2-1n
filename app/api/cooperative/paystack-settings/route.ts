import { financeHold } from "@/lib/cac-registration";
import { ensureCooperativeAccount } from "@/lib/cooperative-account-setup";
import { recordAdminEvent } from "@/lib/console/server";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { staffOwner } from "@/lib/staff-owner";
export async function GET() {
  const session = await staffOwner();
  if(!session) return NextResponse.json({error:"Only a cooperative owner can manage payment settings."},{status:403});
  const { data, error } = await createAdminClient()
    .from("paystack_settings")
    .select("public_key, secret_key, is_enabled, managed_by_platform")
    .eq("organization_id", session.organizationId)
    .maybeSingle();
  if (error)
    return NextResponse.json(
      { error: "Unable to load payment settings" },
      { status: 503 },
    );
  return NextResponse.json({
    settings: data
      ? {
          public_key: data.managed_by_platform ? "" : data.public_key,
          managed_by_platform: data.managed_by_platform,
          is_enabled: data.is_enabled,
          has_secret_key: !!data.secret_key,
        }
      : null,
  });
}
export async function POST(request: Request) {
  const session = await staffOwner();
  if(!session) return NextResponse.json({error:"Only a cooperative owner can manage payment settings."},{status:403});
  const { public_key, secret_key, is_enabled, managed_by_platform } =
    await request.json();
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
  if (public_key.startsWith("pk_live_")) {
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
  if (existing && (public_key !== existing.public_key || (secret_key && secret_key !== existing.secret_key))) {
    const { data: account, error } = await admin
      .from("cooperative_receiving_accounts")
      .select("id,mode")
      .eq("organization_id", session.organizationId)
      .maybeSingle();
    if (error)
      return NextResponse.json(
        { error: "Could not verify existing receiving account" },
        { status: 503 },
      );
    if (
      account &&
      (account.mode !== "test" || effectiveSecret?.split("_")[1] !== "live")
    )
      return NextResponse.json(
        {
          error:
            "A receiving account is linked to this integration. Contact support to rotate keys or change merchant without interrupting payments.",
        },
        { status: 409 },
      );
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
      .select("id").maybeSingle()
    : await admin.from("paystack_settings").insert({...values,organization_id:session.organizationId});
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
  let setup;
  try {
    setup = await ensureCooperativeAccount(session.organizationId);
  } catch {
    setup = { status: "needs_review" };
  }
  return NextResponse.json({ success: true, setup });
}
