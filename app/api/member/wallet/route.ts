import {
  memberWalletSnapshot,
  snapshotTransactions,
} from "@/lib/cooperative-wallet-snapshot";
import { publicMember } from "@/lib/public-member";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export async function GET() {
  try {
    const session = await getMemberSession();

    if (!session)
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const supabase = createAdminClient();
    const organizationId = session.organizationId || session.cooperativeId;

    // Get member
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .eq("organization_id", organizationId)
      .single();

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Get organization
    const { data: organization } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single();

    const snapshot = await memberWalletSnapshot(organizationId, member.id);
    const wallet = snapshot.wallet,
      mode = snapshot.mode;
    if (!organization) throw Error("Cooperative information unavailable");

    // Match the dashboard ledger. An internal transfer has two entries.
    const { data: generalTransactions, error: txError } =
      mode === "test" || !wallet.id
        ? { data: [], error: null }
        : await supabase
            .from("transactions")
            .select(
              "id,transaction_type,amount,status,created_at,description,reference_number,balance_after,metadata",
            )
            .eq("wallet_id", wallet.id)
            .eq("member_id", member.id)
            .eq("organization_id", organizationId)
            .order("created_at", { ascending: false })
            .limit(20);

    if (txError) throw Error("Wallet activity unavailable");
    const transactions = generalTransactions || [];

    // Get pending deposits to show as pending balance
    const pendingDeposits = transactions.filter(
      (tx) => tx.transaction_type === "deposit" && tx.status === "pending",
    );
    const pendingBalance = pendingDeposits.reduce(
      (sum, tx) => sum + Number(tx.amount || 0),
      0,
    );

    // Get savings totals
    const { data: savingsPlans, error: savingsError } = await supabase
      .from("savings_plans")
      .select("current_amount, status")
      .eq("member_id", member.id)
      .eq("organization_id", organizationId)
      .eq("status", "active");

    if (savingsError) throw Error("Savings totals unavailable");
    const { data: totals, error: totalsError } = await supabase.rpc(
      "member_dashboard_totals",
      { p_member: session.memberId, p_org: organizationId },
    );
    if (totalsError || !totals) throw Error("Savings totals unavailable");
    const { data: gateway } = await supabase
      .from("paystack_settings")
      .select("public_key,is_enabled,managed_by_platform")
      .eq("organization_id", organizationId)
      .maybeSingle();
    const testWallet = mode === "test" ? wallet : null;
    return NextResponse.json({
      testWallet,
      testWalletUnavailable: false,
      paymentsEnabled: !!gateway?.is_enabled,
      publicKey:
        gateway?.is_enabled && !gateway.managed_by_platform
          ? gateway.public_key
          : null,
      member: publicMember(member),
      organization: organization
        ? {
            id: organization.id,
            name: organization.name,
            cooperative_id: organization.cooperative_id,
            subscription_plan: organization.subscription_plan,
          }
        : null,
      wallet,
      transactions:
        mode === "test" ? snapshotTransactions(wallet) : transactions,
      savingsBreakdown: {
        personal: totals.personal_savings ?? null,
        programme: totals.programme_savings ?? null,
      },
      totalSavings:
        Number(totals.personal_savings || 0) +
        Number(totals.programme_savings || 0),
      activeSavingsPlans:
        totals.active_personal_savings ?? savingsPlans?.length ?? 0,
      pendingBalance: mode === "test" ? 0 : pendingBalance,
    });
  } catch (error) {
    console.error("Wallet API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
