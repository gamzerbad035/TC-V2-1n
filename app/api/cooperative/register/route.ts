import {
  societyType,
  societyError,
  CAC_LIMIT_MESSAGE,
  type CacFiles,
} from "@/lib/cac-registration";
import { readDocuments, stageDocuments } from "@/lib/cac-storage";
import { validCooperativeSubdomain } from "@/lib/cooperative-domain-policy";

import { guardTurnstile } from "@/lib/turnstile";
import {
  registrationPhoneVerified,
  registrationEmailVerified,
  clearRegistrationEmail,
} from "@/lib/cooperative-email-code";
import { sendRegistrationOpened } from "@/lib/cooperative-registration-notifications";
import { beginCooperativeOnboarding } from "@/lib/cooperative-onboarding";
import { registrationProfile, profileAliases } from "@/lib/cooperative-profile";
import { validateAge } from "@/lib/utils/validation";
import { allowAuthRequest } from "@/lib/auth-actions";
import { normalizeEmail, validPassword } from "@/lib/auth-input";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
import {
  validateSubscriptionPlan,
  validateOrganizationCreation,
  getConstraintViolationMessage,
  VALID_SUBSCRIPTION_PLANS,
} from "@/lib/utils/subscription-validation";

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV === "production") {
    const {siteMode} = await import("@/lib/site-controls");
    if (await siteMode() !== "open") return NextResponse.json({error:"New registrations are paused. Your saved application is available under Track application."},{status:503});
  }
  let staged: ReturnType<typeof stageDocuments> | undefined;
  try {
    if (Number(request.headers.get("content-length")) > 4_300_000)
      return NextResponse.json({ error: CAC_LIMIT_MESSAGE }, { status: 413 });
    let form: FormData | null = null;
    let body;
    try {
      if (
        request.headers.get("content-type")?.startsWith("multipart/form-data")
      ) {
        form = await request.formData();
        const payload = form.get("payload");
        if (
          typeof payload !== "string" ||
          form.getAll("payload").length !== 1 ||
          payload.length > 64_000
        )
          throw Error();
        body = JSON.parse(payload);
      } else body = await request.json();
      if (!body || typeof body !== "object" || Array.isArray(body))
        throw Error();
    } catch {
      return NextResponse.json(
        {
          error:
            "Invalid registration form. Please check your details and files.",
        },
        { status: 400 },
      );
    }
    const botError = await guardTurnstile(
      request,
      body.turnstileToken,
      "signup",
    );
    if (botError) return botError;
    const {
      orgName,
      officialEmail: rawOfficialEmail,
      adminName,
      adminEmail: rawAdminEmail,
      password,
      subscriptionPlan = "standard_annual",
    } = body;

    if (!validCooperativeSubdomain(body.portalSubdomain))
      return NextResponse.json(
        {
          error:
            "Choose a cooperative address using 3–40 lowercase letters, numbers or hyphens, starting with a letter.",
        },
        { status: 400 },
      );
    const evidence = societyType(body.registrationType);
    const issue = societyError(body);
    if (!evidence || issue)
      return NextResponse.json(
        { error: issue || "Choose a cooperative registration type." },
        { status: 400 },
      );
    const profile = registrationProfile(body);
    if (!profile.success)
      return NextResponse.json(
        {
          error: profile.error.issues
            .map((issue) => `${issue.path.join(" ")}: ${issue.message}`)
            .join(". "),
        },
        { status: 400 },
      );
    if (
      typeof body.adminRole !== "string" ||
      !body.adminRole.trim() ||
      body.adminRole.length > 100 ||
      typeof body.adminPhone !== "string" ||
      !/^\+?[0-9 ()-]{10,30}$/.test(body.adminPhone) ||
      body.adminPhone.replace(/\D/g, "").length < 10 ||
      body.adminPhone.replace(/\D/g, "").length > 15 ||
      typeof body.adminDateOfBirth !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(body.adminDateOfBirth) ||
      !Number.isFinite(Date.parse(body.adminDateOfBirth)) ||
      new Date(body.adminDateOfBirth).toISOString().slice(0, 10) !==
        body.adminDateOfBirth ||
      !validateAge(body.adminDateOfBirth).isValid
    )
      return NextResponse.json(
        {
          error:
            "Complete the administrator role, phone number and valid date of birth (18 or older).",
        },
        { status: 400 },
      );
    const officialEmail = normalizeEmail(rawOfficialEmail);
    const adminEmail = normalizeEmail(rawAdminEmail);
    if (!adminEmail || !officialEmail || !validPassword(password))
      return NextResponse.json(
        {
          error:
            "Enter valid emails and a password of 8–72 characters with uppercase, lowercase, a number and a symbol",
        },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`cooperative-register:${adminEmail}`, 3)))
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 },
      );
    // Comprehensive server-side validation
    const validationResult = validateOrganizationCreation({
      orgName,
      officialEmail,
      subscriptionPlan,
      adminName,
      adminEmail,
      password,
    });

    if (!validationResult.isValid) {
      const errorMessages = validationResult.errors
        .map((e) => e.message)
        .join(". ");
      return NextResponse.json(
        {
          error: errorMessages,
          errors: validationResult.errors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 },
      );
    }

    const planValidation = validateSubscriptionPlan(subscriptionPlan);

    if (!planValidation.isValid) {
      return NextResponse.json(
        {
          error: planValidation.error || "Invalid subscription plan selected",
          code: "INVALID_PLAN",
          suggestions: planValidation.suggestions,
          availablePlans: VALID_SUBSCRIPTION_PLANS.map((p) => ({
            code: p,
            name: SUBSCRIPTION_PLANS[p].name,
          })),
        },
        { status: 400 },
      );
    }

    // Use validated plan
    const selectedPlan = planValidation.plan as SubscriptionPlan;
    const planDetails = SUBSCRIPTION_PLANS[selectedPlan];

    if (!planDetails) {
      return NextResponse.json(
        {
          error:
            "The selected subscription plan is not available. Please choose a different plan.",
          code: "PLAN_UNAVAILABLE",
          availablePlans: VALID_SUBSCRIPTION_PLANS,
        },
        { status: 400 },
      );
    }

    if (!(await registrationEmailVerified(adminEmail)))
      return NextResponse.json(
        {
          error: "Verify your administrator email to continue.",
          code: "EMAIL_VERIFICATION_REQUIRED",
        },
        { status: 403 },
      );

    let documents: CacFiles | undefined;
    if (evidence) {
      const result = await readDocuments(evidence, form);
      if ("error" in result)
        return NextResponse.json(
          { error: result.error, code: "REGISTRATION_DOCUMENTS_INVALID" },
          { status: 400 },
        );
      documents = result.files;
    }
    if (
      process.env.VERCEL_ENV === "preview" ||
      (!process.env.VERCEL_ENV &&
        new URL(request.url).hostname.endsWith(".vercel.app"))
    ) {
      return NextResponse.json({ preview: true, success: true });
    }
    if (!(await registrationPhoneVerified(adminEmail, body.adminPhone)))
      return NextResponse.json(
        {
          error: "Verify the administrator’s mobile number before continuing.",
          code: "PHONE_VERIFICATION_REQUIRED",
        },
        { status: 403 },
      );
    const supabase = createAdminClient();

    // Only the verified registration path can start a trial. Paid plans remain gated.
    const isTrial = selectedPlan === "trial";
    if (!isTrial && (body.promoCode || body.expectedPrice !== undefined)) {
      try {
        const { offerPrice } = await import("@/lib/offer-price");
        const price = await offerPrice(
          selectedPlan,
          "registration",
          body.promoCode,
        );
        if (price.amount_kobo !== body.expectedPrice) throw Error();
      } catch {
        return NextResponse.json(
          {
            error:
              "Your offer has changed. Review the plan price or reapply your code before continuing.",
          },
          { status: 409 },
        );
      }
    }

    const orgSlug = body.portalSubdomain;
    const { data: addressAvailable, error: addressError } = await supabase.rpc(
      "cooperative_subdomain_available",
      { p_name: body.portalSubdomain },
    );
    if (addressError)
      return NextResponse.json(
        {
          error:
            "Cooperative address verification is unavailable. Please retry.",
        },
        { status: 503 },
      );
    if (addressAvailable !== true)
      return NextResponse.json(
        {
          error:
            "That cooperative address is already reserved. Choose another.",
        },
        { status: 409 },
      );

    // Check for duplicate organization email
    const { data: existingOrgEmail } = await supabase
      .from("organizations")
      .select("email")
      .eq("email", officialEmail)
      .maybeSingle();

    if (existingOrgEmail) {
      return NextResponse.json(
        { error: "This organization email is already registered." },
        { status: 400 },
      );
    }

    // Check for duplicate admin email
    const { data: existingAdminEmail } = await supabase
      .from("organization_admins")
      .select("email")
      .eq("email", adminEmail)
      .maybeSingle();

    if (existingAdminEmail) {
      return NextResponse.json(
        { error: "This admin email is already registered." },
        { status: 400 },
      );
    }

    if (evidence && documents) {
      staged = stageDocuments(supabase, evidence, documents, {
        cvn: body.cvn?.trim() || "",
        position: body.adminRole.trim(),
        emailVerified: true,
        phoneVerified: true,
        identity: "manual",
      });
      try {
        await staged.upload();
      } catch {
        return NextResponse.json(
          {
            error:
              "Registration documents could not be saved securely. Please retry. No account was created.",
          },
          { status: 503 },
        );
      }
    }
    // Confirm only after the server has verified the registration email code.
    const { data: authData, error: authError } =
      await supabase.auth.admin.createUser({
        email: adminEmail,
        password: password,
        email_confirm: true,
        user_metadata: {
          full_name: adminName,
          role: "cooperative_admin",
        },
      });

    if (authError) {
      return NextResponse.json(
        {
          error: /already.*registered|already.*exists/i.test(authError.message)
            ? "An account already uses this administrator email. Use another email or contact support with your Cooperative ID to recover an interrupted registration; do not create a duplicate account."
            : "Account setup could not be completed. Please retry.",
          code: /already.*registered|already.*exists/i.test(authError.message)
            ? "ACCOUNT_EXISTS"
            : "ACCOUNT_SETUP_FAILED",
        },
        { status: 409 },
      );
    }

    if (!authData.user) {
      return NextResponse.json(
        { error: "Failed to create user account" },
        { status: 400 },
      );
    }

    // Generate cooperative ID
    const coopId = `COOP${Date.now().toString().slice(-8)}`;

    // Use one server timestamp for the full seven-day term. Never trust client dates.
    const start = Date.now();
    const trialStart = new Date(start).toISOString();
    const trialEnd = new Date(start + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: orgData, error: orgError } = await supabase
      .from("organizations")
      .insert({
        ...(staged && { id: staged.id }),
        cooperative_id: coopId,
        receiving_account_consent: body.receivingAccountConsent === true,
        slug: orgSlug,
        portal_subdomain: body.portalSubdomain,
        ...profileAliases(profile.data),
        subscription_plan: selectedPlan,
        subscription_status: isTrial ? "trial" : "pending_payment",
        subscription_start_date: isTrial ? trialStart : null,
        subscription_end_date: isTrial ? trialEnd : null,
        status: isTrial ? "active" : "pending",
        ...(isTrial && {
          approved_at: trialStart,
          approved_by: "system_auto_trial",
        }),
      })
      .select()
      .single();

    if (orgError) {
      // Rollback: delete auth user
      await supabase.auth.admin.deleteUser(authData.user.id);
      console.error("Organization creation failed", { code: orgError.code });

      // Handle specific constraint violations with user-friendly messages
      const userFriendlyMessage = getConstraintViolationMessage(
        orgError.message,
      );

      return NextResponse.json(
        {
          error:
            orgError.code === "23505" &&
            /portal_subdomain|slug|cooperative address.*reserved/i.test(
              orgError.message,
            )
              ? "That cooperative address was just reserved. Choose another."
              : userFriendlyMessage,
          code: orgError.code || "ORG_CREATE_ERROR",
          details:
            process.env.NODE_ENV === "development"
              ? orgError.message
              : undefined,
        },
        { status: 400 },
      );
    }

    if (!orgData) {
      await supabase.auth.admin.deleteUser(authData.user.id);
      return NextResponse.json(
        { error: "Failed to create organization" },
        { status: 400 },
      );
    }

    // Create organization admin link
    const { error: adminError } = await supabase
      .from("organization_admins")
      .insert({
        user_id: authData.user.id,
        organization_id: orgData.id,
        full_name: adminName,
        email: adminEmail,
        phone: body.adminPhone.trim(),
        status: "active",
        is_primary: true,
        role: "super_admin",
      })
      .select()
      .single();

    if (adminError) {
      // Rollback: delete organization and auth user
      await supabase.from("organizations").delete().eq("id", orgData.id);
      await supabase.auth.admin.deleteUser(authData.user.id);
      console.error("[v0] Admin link error:", adminError);
      return NextResponse.json(
        { error: `Failed to link administrator: ${adminError.message}` },
        { status: 400 },
      );
    }

    staged = undefined; // The linked organization now owns the private documents.
    // For trial plans: initialize cooperative wallet immediately so the dashboard works on first login
    {
      const { error: walletError } = await supabase
        .from("cooperative_wallets")
        .insert({
          organization_id: orgData.id,
          balance: 0,
          total_loans_disbursed: 0,
          total_repayments_received: 0,
          total_deposits: 0,
          total_withdrawals: 0,
        });
      if (walletError && !walletError.message?.includes("duplicate")) {
        console.error(
          "[v0] Trial wallet init error (non-critical):",
          walletError,
        );
      }
    }

    // Receiving-account provisioning is deferred until approval.
    try {
      await supabase.from("cooperative_registration_drafts").delete().eq("email",adminEmail);
    } catch { /* A registered owner always takes precedence over a draft. */ }
    await clearRegistrationEmail();
    let confirmationEmailSent = false;
    if (isTrial) {
      try {
        confirmationEmailSent = await sendRegistrationOpened(
          {
            id: orgData.id,
            name: orgName,
            cooperative_id: coopId,
            portal_subdomain: orgData.portal_subdomain,
            status: orgData.status,
          },
          adminEmail,
          isTrial,
        );
      } catch {
        console.error("Registration confirmation email could not be delivered");
      }
    }

    let checkout: { authorization_url?: string; statusUrl?: string } = {
      statusUrl: "/auth/registration-status",
    };
    let checkoutError: string | undefined;
    try {
      checkout = await beginCooperativeOnboarding(
        {
          userId: authData.user.id,
          organizationId: orgData.id,
          email: adminEmail,
        },
        selectedPlan,
        new URL(request.url).origin,
        body.promoCode,
        body.expectedPrice,
      );
    } catch (error) {
      checkoutError =
        error instanceof Error
          ? error.message
          : "Checkout could not be started. Resume registration; do not register again.";
    }
    return NextResponse.json({
      success: true,
      checkoutUrl: checkout.authorization_url,
      statusUrl: checkout.statusUrl || "/auth/registration-status",
      checkoutError,
      confirmationEmailSent,
      cooperativeId: coopId,
      portalAddress: `https://${orgData.portal_subdomain}.coovantaos.com.ng`,
      email: adminEmail,
      plan: selectedPlan,
      planName: planDetails.name,
      priceNaira: isTrial
        ? 0
        : body.expectedPrice === undefined
          ? undefined
          : body.expectedPrice / 100,
      isTrial,
      status: orgData.status,
      trialEndDate: isTrial ? orgData.subscription_end_date : undefined,
    });
  } catch {
    console.error("Cooperative registration could not be completed");
    return NextResponse.json(
      {
        error: "An error occurred during registration. Please contact support.",
      },
      { status: 500 },
    );
  } finally {
    if (staged) await staged.discard();
  }
}
