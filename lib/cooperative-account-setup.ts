import { PaymentProviderError } from "@/lib/cooperative-wallet";
import { createAdminClient } from "@/lib/supabase/server";
import {
  accountProfile,
  generateReceivingAccount,
} from "@/lib/cooperative-receiving-account";
export async function ensureCooperativeAccount(orgId: string, expectedMode?: string) {
  const db = createAdminClient();
  const { data: org, error } = await db
    .from("organizations")
    .select(
      "id,email,official_email,official_phone,phone,receiving_account_consent",
    )
    .eq("id", orgId)
    .single();
  if (error || !org) throw Error("Cooperative profile is unavailable.");
  const save = async (status: string) => {
    const r = await db.from("cooperative_receiving_setup").upsert(
      {
        organization_id: orgId,
        status,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "organization_id" },
    );
    if (r.error) throw Error("Account setup status could not be saved.");
    return { status };
  };
  if (!org.receiving_account_consent) return save("authorization_required");
  const { data: settings, error: gatewayError } = await db
    .from("paystack_settings")
    .select("is_enabled")
    .eq("organization_id", orgId)
    .maybeSingle();
  if (gatewayError) throw Error("Payment configuration is unavailable.");
  if (!settings?.is_enabled) return save("waiting_gateway");
  const { data: owner, error: ownerError } = await db
    .from("organization_admins")
    .select("full_name,email,phone")
    .eq("organization_id", orgId)
    .eq("is_primary", true)
    .single();
  if (ownerError || !owner) return save("profile_required");
  const names = owner.full_name?.trim().split(/\s+/) || [];
  const profile = accountProfile.safeParse({
    first_name: names[0],
    last_name: names.slice(1).join(" "),
    email: org.official_email || org.email,
    phone: (org.official_phone || org.phone || owner.phone || "").replace(
      /[ ()-]/g,
      "",
    ),
    consent: true,
  });
  if (!profile.success) return save("profile_required");
  await save("pending");
  try {
    const account = await generateReceivingAccount(orgId, profile.data, expectedMode);
    await save("active");
    return { status: "active", account };
  } catch (error) {
    await save("needs_review");
    const known =
      error instanceof Error && error.name === "ReceivingAccountError";
    const provider = error instanceof PaymentProviderError;
    console.error("Receiving account setup failed", {
      stage: provider
        ? error.stage
        : known
          ? "account_ownership"
          : "account_generation",
      status: provider ? error.status : undefined,
    });
    return {
      status: "needs_review",
      message:
        provider || known
          ? error.message
          : "Receiving-account setup could not be completed. Retry or contact platform support.",
    };
  }
}
