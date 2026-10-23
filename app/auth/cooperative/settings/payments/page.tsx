import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { PaystackSettingsForm } from "@/components/cooperative/paystack-settings-form";

export const dynamic = "force-dynamic";

export default async function PaymentSettingsPage() {
  const cookieStore = await cookies();
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  // Get organization for the admin using admin client to bypass RLS
  const { data: orgAdmin } = await adminClient
    .from("organization_admins")
    .select("organization_id, organizations(*)")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!orgAdmin?.organizations) redirect("/auth/login");

  const organization = orgAdmin.organizations as any;

  // Get existing Paystack settings (also use adminClient to bypass RLS)
  const { data: paystackSettings } = await adminClient
    .from("paystack_settings")
    .select("*")
    .eq("organization_id", organization.id)
    .maybeSingle();

  return (
    <div className="min-h-screen bg-gray-50">
      <CooperativeNav
        user={user}
        organization={organization}
        pendingCount={0}
      />

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Payment Settings</h1>
          <p className="text-gray-600">
            Configure Paystack to receive payments from members
          </p>
        </div>

        <PaystackSettingsForm
          organizationId={organization.id}
          existingSettings={
            paystackSettings
              ? {
                  managed_by_platform: paystackSettings.managed_by_platform,
                  public_key: paystackSettings.managed_by_platform
                    ? ""
                    : paystackSettings.public_key,
                  is_enabled: paystackSettings.is_enabled,
                  has_secret_key: !!paystackSettings.secret_key,
                }
              : null
          }
        />
      </main>
    </div>
  );
}
