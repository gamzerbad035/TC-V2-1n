import WorkspaceLink from "@/components/shared/navigation-link";
import { SectionLoading } from "@/components/shared/page-loading";
import { staffOwner } from "@/lib/staff-owner";
import { Suspense } from "react";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ApplicationsManager } from "@/components/cooperative/applications-manager";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";

export const dynamic = "force-dynamic";

export default async function ApplicationsPage() {
  const authClient = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  const organizationId = actor.organizationId;

  const { data: organization } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", organizationId)
    .maybeSingle();

  if (!organization) {
    redirect("/auth/login");
  }

  let loans: any[] = [];
  let services: any[] = [];
  const loadErrors: string[] = [];

  // Fetch loans with member and loan type info
  try {
    const { data: loansData, error: loansError } = await adminClient
      .from("loans")
      .select(
        `
        id,
        loan_amount,
        total_amount,pricing_snapshot,
        monthly_payment,
        interest_rate,
        duration_months,
        purpose,
        status,
        rejection_reason,
        created_at,
        member_id,
        loan_type_id,
        paystack_account_number,
        paystack_account_name,
        paystack_bank_name,
        paystack_customer_code
      `,
      )
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false });

    if (loansError) {
      loadErrors.push(
        "Loan applications could not be loaded. Refresh to retry.",
      );
    } else if (loansData && loansData.length > 0) {
      // Get unique member IDs and loan type IDs
      const memberIds = [
        ...new Set(loansData.map((l) => l.member_id).filter(Boolean)),
      ];
      const loanTypeIds = [
        ...new Set(loansData.map((l) => l.loan_type_id).filter(Boolean)),
      ];

      let membersMap: Record<string, any> = {};
      if (memberIds.length > 0) {
        const { data: membersData, error: membersError } = await adminClient
          .from("members")
          .select(
            "id, full_name, member_id, email, phone, address, occupation, bank_account_number, bank_account_name, bank_code",
          )
          .in("id", memberIds)
          .eq("organization_id", organizationId);

        if (membersError) throw membersError;
        if (membersData) {
          membersMap = Object.fromEntries(membersData.map((m) => [m.id, m]));
        }
      }

      // Fetch loan types
      let loanTypesMap: Record<string, any> = {};
      if (loanTypeIds.length > 0) {
        const { data: loanTypesData, error: loanTypesError } = await adminClient
          .from("loan_types")
          .select("id, name")
          .in("id", loanTypeIds)
          .eq("organization_id", organizationId);

        if (loanTypesError) throw loanTypesError;
        if (loanTypesData) {
          loanTypesMap = Object.fromEntries(
            loanTypesData.map((lt) => [lt.id, lt]),
          );
        }
      }

      // Combine data
      loans = loansData
        .map((loan) => ({
          ...loan,
          members: membersMap[loan.member_id] || null,
          loan_types: loanTypesMap[loan.loan_type_id] || null,
        }))
        .filter((loan) => loan.members !== null); // Filter out loans with missing members
    }
  } catch (error) {
    loadErrors.push("Loan applications could not be loaded. Refresh to retry.");
  }

  // Fetch service applications with member and service info
  try {
    const { data: servicesData, error: servicesError } = await adminClient
      .from("service_applications")
      .select(
        `
        id,
        notes:additional_notes,
        requested_amount,
        purpose,
        application_details,
        admin_notes,
        status,
        rejection_reason,
        created_at,
        member_id,
        service_id
      `,
      )
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false });

    if (servicesError) {
      loadErrors.push(
        "Service applications could not be loaded. Refresh to retry.",
      );
    } else if (servicesData && servicesData.length > 0) {
      // Get unique member IDs and service IDs
      const memberIds = [
        ...new Set(servicesData.map((s) => s.member_id).filter(Boolean)),
      ];
      const serviceIds = [
        ...new Set(servicesData.map((s) => s.service_id).filter(Boolean)),
      ];

      let membersMap: Record<string, any> = {};
      if (memberIds.length > 0) {
        const { data: membersData, error: membersError } = await adminClient
          .from("members")
          .select(
            "id, full_name, member_id, email, phone, address, occupation, bank_account_number, bank_account_name, bank_code",
          )
          .in("id", memberIds)
          .eq("organization_id", organizationId);

        if (membersError) throw membersError;
        if (membersData) {
          membersMap = Object.fromEntries(membersData.map((m) => [m.id, m]));
        }
      }

      // Fetch cooperative services
      let servicesMap: Record<string, any> = {};
      if (serviceIds.length > 0) {
        const { data: coopServicesData, error: coopServicesError } =
          await adminClient
            .from("cooperative_services")
            .select("id, service_name")
            .in("id", serviceIds)
            .eq("organization_id", organizationId);

        if (coopServicesError) throw coopServicesError;
        if (coopServicesData) {
          servicesMap = Object.fromEntries(
            coopServicesData.map((s) => [s.id, s]),
          );
        }
      }

      // Combine data
      services = servicesData
        .map((service) => ({
          ...service,
          members: membersMap[service.member_id] || null,
          cooperative_services: servicesMap[service.service_id] || null,
        }))
        .filter((service) => service.members !== null); // Filter out services with missing members
    }
  } catch (error) {
    loadErrors.push(
      "Service applications could not be loaded. Refresh to retry.",
    );
  }

  const { count: pendingMembersCount } = await adminClient
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "pending");

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav
        user={user}
        organization={organization}
        pendingCount={pendingMembersCount || 0}
      />

      <div className="container mx-auto p-6 max-w-7xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold">Applications</h1>
          <p className="text-muted-foreground mt-2">
            Review member applications. Complete guarantor checks and credit
            assessments in{" "}
            <WorkspaceLink
              href="/auth/cooperative/loans"
              className="font-semibold text-blue-700 underline"
            >
              Loan management
            </WorkspaceLink>
            .
          </p>
        </div>

        {loadErrors.length > 0 && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {loadErrors.map((message) => (
              <p key={message}>{message}</p>
            ))}
          </div>
        )}
        <Suspense fallback={<SectionLoading label="Loading applications" />}>
          <ApplicationsManager
            organizationId={organization.id}
            initialLoans={loans}
            initialServices={services}
          />
        </Suspense>
      </div>
    </div>
  );
}
