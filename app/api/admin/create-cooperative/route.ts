import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { sendAdminInvitation } from "@/lib/admin-invitation";
import { createAdminClient } from "@/lib/supabase/admin";
import { removeOrphanedAuthUser } from "@/lib/remove-orphaned-auth-user";
import { normalizeEmail, validPassword } from "@/lib/auth-input";
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription";
import { validateCooperativeForm } from "@/lib/validation/cooperative-form";
import { BASE_DOMAIN } from "@/lib/cooperative-domain-policy";

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  try {
    const actor = await platformActor();
    if (!actor)
      return fail("Active administrative access with MFA is required.", 403);
    const body = await request.json().catch(() => null);
    const field = (key: string) =>
      typeof body?.[key] === "string" ? body[key].trim() : "";
    const name = field("name");
    const email = normalizeEmail(body?.email);
    const phone = field("phone");
    const address = field("address");
    const adminName = field("adminName");
    const plan = field("subscriptionPlan");
    const password = body?.password;
    if (!Object.hasOwn(SUBSCRIPTION_PLANS, plan))
      return fail("Choose a valid subscription plan.", 400);
    if (!validPassword(password))
      return fail(
        "Use 8–72 characters with uppercase, lowercase, a number and a symbol.",
        400,
      );
    const errors = validateCooperativeForm({
      name,
      email,
      phone,
      address,
      adminName,
      password,
      planType: plan,
    });
    if (errors.length) return fail(errors[0].message, 400);

    const db = createAdminClient();
    const { data: auth, error: authError } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: adminName, role: "cooperative_admin" },
    });
    if (authError || !auth.user) {
      if (
        authError?.code === "email_exists" ||
        /already.*(registered|exists)/i.test(authError?.message || "")
      )
        return fail("An account already uses this email address.", 409);
      return fail(
        "Unable to create the administrator login. Check the email and password and retry.",
        400,
      );
    }
    const owner = auth.user.id;
    let org;
    try {
      const { data, error } = await db.rpc(
        "create_administrative_cooperative",
        {
          p_actor: actor.userId,
          p_owner: owner,
          p_name: name,
          p_email: email,
          p_phone: phone,
          p_address: address,
          p_contact: adminName,
          p_plan: plan,
          p_code: `COOP${randomInt(10000000, 100000000)}`,
        },
      );
      if (error || !data?.id || !data.portal_subdomain)
        throw error ?? Error("Missing cooperative");
      org = data;
    } catch (error) {
      // The RPC rolls back all application rows on failure. A lost response
      // can also mean a committed transaction. Never remove a linked identity.
      const removed = await removeOrphanedAuthUser(owner).catch(() => false);
      if (!removed)
        return fail(
          "Setup could not be confirmed. Check the cooperative list before retrying.",
          503,
        );
      if ((error as { code?: string })?.code === "23505")
        return fail(
          "This email or cooperative ID is already in use. Check the cooperative list.",
          409,
        );
      return fail("The cooperative could not be created. Please retry.", 503);
    }
    let invitationEmailSent = false;
    try {
      await sendAdminInvitation(email, org);
      invitationEmailSent = true;
    } catch {
      console.error("Cooperative account invitation unavailable", {
        organizationId: org.id,
      });
    }
    await recordAdminEvent(request, actor, "cooperative.created", "success", {
      organizationId: org.id,
      invitationEmailSent,
    });
    return NextResponse.json({
      success: true,
      invitationEmailSent,
      cooperativeId: org.cooperative_id,
      email,
      portalAddress: `https://${org.portal_subdomain}.${BASE_DOMAIN}/login`,
      message: "Cooperative created successfully",
    });
  } catch {
    return fail(
      "Unable to confirm cooperative creation. Check the cooperative list before retrying.",
      503,
    );
  }
}
