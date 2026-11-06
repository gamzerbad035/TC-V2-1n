import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PaystackSettingsForm } from "@/components/cooperative/paystack-settings-form";

export const dynamic = "force-dynamic";

export default async function PaystackSettingsPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  // Check if user is org admin — use adminClient to bypass any future RLS
  const { data: orgAdmin } = await adminClient
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle();

  let organizationId = orgAdmin?.organization_id;

  if (!organizationId) {
    const { data: coopUser } = await adminClient
      .from("cooperative_users")
      .select("organization_id")
      .eq("user_id", user.id)
      .in("role", ["admin", "cooperative_admin"])
      .maybeSingle();

    organizationId = coopUser?.organization_id;
  }

  if (!organizationId) redirect("/auth/login");

  // Get organization
  const { data: organization } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", organizationId)
    .maybeSingle();

  if (!organization) redirect("/auth/login");

  // Get existing Paystack settings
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
          <h1 className="text-3xl font-bold text-gray-900">
            Paystack Settings
          </h1>
          <p className="text-gray-600">
            Configure Paystack for live payment processing
          </p>
        </div>

        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Paystack API Keys</CardTitle>
            <CardDescription>
              Enter your Paystack API keys to enable live payments. Get your
              keys from{" "}
              <a
                href="https://dashboard.paystack.com/#/settings/developers"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-600 hover:underline"
              >
                Paystack Dashboard
              </a>
            </CardDescription>
          </CardHeader>
          <CardContent>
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
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
