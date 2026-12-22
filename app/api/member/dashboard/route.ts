import {
  memberWalletSnapshot,
  snapshotTransactions,
} from "@/lib/cooperative-wallet-snapshot";
import { visibleAnnouncements } from "@/lib/console/server";
import { publicMember } from "@/lib/public-member";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export async function GET() {
  try {
    const session = await getMemberSession();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();

    // Get member with organization
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Check if profile is complete - require essential fields
    const isProfileComplete = !!(
      member.phone &&
      member.occupation &&
      member.date_of_birth &&
      member.address &&
      member.bank_account_number &&
      member.bank_account_name &&
      member.bank_code
    );

    // Get organization
    const { data: organization } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", session.organizationId)
      .maybeSingle();

    if (!organization) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 },
      );
    }

    // Fetch all data in parallel
    const [
      walletResult,
      loansResult,
      guarantees,
      applicationsResult,
      servicesResult,
      announcementsResult,
      totalsResult,
    ] = await Promise.all([
      memberWalletSnapshot(session.organizationId, member.id)
        .then((snapshot) => ({
          data: snapshot.wallet,
          mode: snapshot.mode,
          error: null,
        }))
        .catch(() => ({ data: null, mode: null, error: true })),
      supabase
        .from("loans")
        .select(
          "id,loan_amount,balance,status,monthly_payment,application_date,next_payment_due_date,loan_types(name)",
        )
        .eq("member_id", member.id)
        .eq("organization_id", session.organizationId)
        .in("status", [
          "pending",
          "approved",
          "active",
          "disbursed",
          "defaulted",
        ])
        .order("next_payment_due_date", { ascending: true, nullsFirst: false }),
      !session.requirePasswordChange &&
      ["active", "approved"].includes(session.status)
        ? supabase.rpc("loan_guarantee_inbox", {
            p_org: session.organizationId,
            p_member: member.id,
          })
        : { data: [], error: null },
      supabase
        .from("service_applications")
        .select("*, cooperative_services(service_name, category)")
        .eq("member_id", member.id)
        .eq("organization_id", session.organizationId)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("cooperative_services")
        .select("*")
        .eq("organization_id", session.organizationId)
        .eq("status", "active")
        .limit(6),
      visibleAnnouncements("members", session.organizationId)
        .then((data) => ({ data, error: null }))
        .catch(() => ({ data: [], error: true })),
      supabase.rpc("member_dashboard_totals", {
        p_member: session.memberId,
        p_org: session.organizationId,
      }),
    ]);

    const warnings = [
      walletResult,
      loansResult,
      guarantees,
      applicationsResult,
      servicesResult,
      totalsResult,
      announcementsResult,
    ].some((result) => !!result.error);
    const { data: transactions, error: transactionsError } =
      walletResult.mode === "test"
        ? { data: snapshotTransactions(walletResult.data!), error: null }
        : walletResult.data
          ? await supabase
              .from("transactions")
              .select(
                "id,amount,transaction_type,status,description,created_at,metadata",
              )
              .eq("organization_id", session.organizationId)
              .eq("member_id", session.memberId)
              .eq(
                "wallet_id",
                walletResult.data.id || "00000000-0000-0000-0000-000000000000",
              )
              .order("created_at", { ascending: false })
              .limit(8)
          : { data: [], error: null };
    return NextResponse.json({
      sections: {
        wallet: !walletResult.error,
        loans: !loansResult.error,
        applications: !applicationsResult.error,
        services: !servicesResult.error,
        announcements: !announcementsResult.error,
        transactions: !walletResult.error && !transactionsError,
      },
      announcements: announcementsResult.data,
      profileComplete: isProfileComplete,
      totals: totalsResult.error ? null : totalsResult.data,
      transactions: transactions || [],
      partialError: warnings || !!transactionsError,
      member: publicMember(member),
      organization: {
        id: organization.id,
        name: organization.name,
        cooperative_id: organization.cooperative_id,
      },
      testMode: walletResult.mode === "test",
      wallet: walletResult.error ? null : walletResult.data,
      pendingGuarantees:
        guarantees.error || !Array.isArray(guarantees.data)
          ? null
          : guarantees.data.filter(
              (item: { response: string; status: string }) =>
                item.response === "pending" && item.status === "pending",
            ).length,
      loans: loansResult.data || [],
      applications: applicationsResult.data || [],
      services: servicesResult.data || [],
    });
  } catch (error) {
    console.error("Dashboard error:", error);
    return NextResponse.json(
      { error: "Failed to load dashboard" },
      { status: 500 },
    );
  }
}
