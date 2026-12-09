import { NextResponse } from "next/server";
import {
  platformActor,
  cooperativeActor,
  recordAdminEvent,
} from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest, sendMemberAction } from "@/lib/auth-actions";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/auth-input";
import { registrationEmail } from "@/lib/cooperative-registration-email";
async function actorFor(platform: boolean) {
  return platform ? platformActor() : cooperativeActor();
}
export async function supportLookup(request: Request, platform: boolean) {
  try {
    const actor = await actorFor(platform);
    if (!actor)
      return NextResponse.json(
        { error: "Administrator access required" },
        { status: 403 },
      );
    const q = (new URL(request.url).searchParams.get("q") || "").trim();
    if (q.length < 3 || q.length > 150 || !/^[\w@.+ -]+$/.test(q))
      return NextResponse.json(
        {
          error:
            "Enter at least three characters of an ID, name, email or payment reference.",
        },
        { status: 400 },
      );
    const db = createAdminClient(),
      scope = platform ? null : actor.organizationId;
    const pattern = "%" + q.replace(/[%_]/g, "") + "%";
    let oq = db
      .from("organizations")
      .select(
        "id,name,cooperative_id,status,subscription_plan,subscription_status,email",
      )
      .or(
        `cooperative_id.ilike.${pattern},name.ilike.${pattern},email.ilike.${pattern}`,
      )
      .limit(20);
    if (scope) oq = oq.eq("id", scope);
    let mq = db
      .from("members")
      .select(
        "id,organization_id,member_id,full_name,email,status,email_verified,last_login,locked_until",
      )
      .or(
        `member_id.ilike.${pattern},full_name.ilike.${pattern},email.ilike.${pattern}`,
      )
      .limit(20);
    if (scope) mq = mq.eq("organization_id", scope);
    const [orgs, members] = await Promise.all([oq, mq]);
    if (orgs.error || members.error) throw Error("Search unavailable");
    const ids = (orgs.data || []).map((o) => o.id);
    const matchedMembers = (members.data || []).map((m) => m.id);
    const references = async (
      table: string,
      columns: string,
      referenceField = "reference",
    ) => {
      let query = db
        .from(table)
        .select(columns)
        .order("created_at", { ascending: false })
        .limit(25);
      if (scope) query = query.eq("organization_id", scope);
      if (ids.length) query = query.in("organization_id", ids);
      else if (
        matchedMembers.length &&
        table !== "cooperative_subscription_invoices"
      )
        query = query.in("member_id", matchedMembers);
      else query = query.ilike(referenceField, pattern);
      const r = await query;
      if (r.error) throw Error("Payment records unavailable");
      return r.data as unknown as Record<string, any>[];
    };
    const [subscriptions, operations, receipts, transactions] =
      await Promise.all([
        platform
          ? references(
              "cooperative_subscription_invoices",
              "organization_id,reference,status,mode,amount_kobo,paid_at,created_at",
            )
          : Promise.resolve([]),
        references(
          "cooperative_wallet_operations",
          "organization_id,member_id,reference,kind,status,amount,created_at",
        ),
        references(
          "paystack_bank_receipts",
          "organization_id,member_id,reference,status,mode,amount,created_at",
        ),
        references(
          "transactions",
          "organization_id,member_id,reference_number,transaction_type,status,amount,created_at",
          "reference_number",
        ),
      ]);
    return NextResponse.json(
      {
        organizations: orgs.data,
        members: members.data,
        payments: [
          ...(subscriptions || []).map((p) => ({
            ...p,
            source: "Subscription",
            amount: Number(p.amount_kobo) / 100,
          })),
          ...(operations || []).map((p) => ({
            ...p,
            source: "Wallet operation",
          })),
          ...(receipts || []).map((p) => ({ ...p, source: "Bank receipt" })),
          ...(transactions || []).map((p) => ({
            ...p,
            reference: p.reference_number,
            source: "Member payment",
          })),
        ],
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Support records could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}
export async function supportReset(request: Request, platform: boolean) {
  try {
    const actor = await actorFor(platform);
    if (!actor)
      return NextResponse.json(
        { error: "Administrator access required" },
        { status: 403 },
      );
    const body = await request.json();
    const action = body.action || "password_reset";
    if (
      !["password_reset", "resend_account"].includes(action) ||
      !/^[a-f0-9-]{36}$/i.test(body.id || "") ||
      !["member", "cooperative"].includes(body.kind) ||
      typeof body.reason !== "string" ||
      body.reason.trim().length < 10 ||
      body.reason.length > 1000
    )
      return NextResponse.json(
        {
          error:
            "Choose an account and add the customer request reason (10–1000 characters).",
        },
        { status: 400 },
      );
    if (!platform && body.kind !== "member")
      return NextResponse.json(
        { error: "Only member support is available here." },
        { status: 403 },
      );
    if (action === "resend_account" && body.kind !== "member")
      return NextResponse.json(
        { error: "Account invitations are available for members only." },
        { status: 400 },
      );
    const db = createAdminClient();
    let targetQuery =
      body.kind === "member"
        ? db
            .from("members")
            .select(
              "id,organization_id,email,full_name,auth_version,member_id,email_verified,password_changed,status",
            )
            .eq("id", body.id)
        : db
            .from("organization_admins")
            .select("id,organization_id,email,user_id")
            .eq("organization_id", body.id)
            .eq("is_primary", true);
    if (!platform)
      targetQuery = targetQuery.eq("organization_id", actor.organizationId);
    const { data: targetData, error } = await targetQuery.maybeSingle();
    const target = targetData as unknown as {
      id: string;
      organization_id: string;
      email: string;
      user_id?: string;
      full_name?: string;
      auth_version?: number;
      member_id?: string;
      email_verified?: boolean;
      password_changed?: boolean;
      status?: string;
    } | null;
    if (error) throw error;
    if (!target)
      return NextResponse.json(
        { error: "Account not found in your access scope." },
        { status: 404 },
      );
    if (action === "resend_account" && target.email_verified)
      return NextResponse.json(
        {
          error:
            "This email is already verified. Use Send password reset to help the member regain access.",
        },
        { status: 409 },
      );
    const event =
      action === "resend_account"
        ? "support.account_email"
        : "support.password_reset";
    if (
      !(await allowAuthRequest("support-reset:" + body.kind + ":" + body.id, 3))
    )
      return NextResponse.json(
        {
          error:
            "A reset was recently requested. Please wait before sending another.",
        },
        { status: 429 },
      );
    const recorded = await recordAdminEvent(
      request,
      { ...actor, organizationId: target.organization_id },
      event + "_requested",
      "success",
      {
        target_kind: body.kind,
        target_id: body.id,
        reason: body.reason.trim(),
      },
    );
    if (!recorded) throw Error("Audit unavailable");
    let delivery: { messageId?: string } | undefined;
    if (body.kind === "member") {
      if (
        action === "resend_account" &&
        !(
          target.password_changed === false &&
          ["active", "approved"].includes(target.status || "")
        )
      ) {
        delivery = await sendMemberAction(target, "verify");
      } else {
        let setup;
        if (
          !target.email_verified &&
          target.password_changed === false &&
          ["active", "approved"].includes(target.status || "")
        ) {
          const { data: org, error: orgError } = await db
            .from("organizations")
            .select("name")
            .eq("id", target.organization_id)
            .single();
          if (orgError || !org) throw Error("Cooperative details unavailable");
          setup = {
            cooperativeName: org.name,
            memberId: target.member_id || "",
          };
        }
        delivery = await sendMemberAction(target, "reset", setup);
      }
    } else {
      if (!target.user_id) throw Error("Native account unavailable");
      const { data: user, error: userError } = await db.auth.admin.getUserById(
        target.user_id,
      );
      if (
        userError ||
        user.user?.email?.toLowerCase() !== target.email.toLowerCase()
      )
        throw Error("Owner identity mismatch");
      const { data: link, error: linkError } = await db.auth.admin.generateLink(
        { type: "recovery", email: target.email },
      );
      if (linkError || !link?.properties?.hashed_token)
        throw Error("Recovery unavailable");
      const url =
        siteUrl() +
        "/auth/confirm?type=recovery&token_hash=" +
        encodeURIComponent(link.properties.hashed_token);
      const mail = await sendEmail({
        to: target.email,
        subject: "Reset your CoovantaOS password",
        html: registrationEmail(
          "Reset your password",
          `<p>A password reset was requested for your account through CoovantaOS support.</p><p><a href="${url}">Choose a new password</a></p><p>If you did not request this, contact support.</p>`,
        ),
      });
      if (!mail.success) throw Error("Email unavailable");
    }
    await recordAdminEvent(
      request,
      { ...actor, organizationId: target.organization_id },
      event + "_sent",
      "success",
      {
        target_kind: body.kind,
        target_id: body.id,
        email_message_id: delivery?.messageId || null,
      },
    );
    return NextResponse.json({
      success: true,
      message:
        action === "resend_account"
          ? "Account email accepted by the email service. Ask the member to check their inbox and spam folder."
          : "Password-reset email accepted by the email service. Ask the member to check their inbox and spam folder.",
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "The email could not be sent. Please try again or contact platform support. No password was changed.",
      },
      { status: 503 },
    );
  }
}
