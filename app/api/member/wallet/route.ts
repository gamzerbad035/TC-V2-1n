import {
  memberWalletSnapshot,
  snapshotTransactions,
} from "@/lib/cooperative-wallet-snapshot";
import { publicMember } from "@/lib/public-member";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export async function GET(request: Request) {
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

    const params = new URL(request.url).searchParams;
    const page = Number(params.get("page") || 1);
    const reference = params.get("reference")?.trim() || "";
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1000000 ||
      reference.length > 150
    )
      return NextResponse.json(
        { error: "Check the page or reference." },
        { status: 400 },
      );
    const start = (page - 1) * 20;
    const history = async () => {
      if (mode === "test")
        return {
          rows: snapshotTransactions(wallet)
            .filter((t: any) => !reference || t.reference_number === reference)
            .slice(start, start + 21),
          pending: 0,
        };
      if (!wallet.id) return { rows: [], pending: 0 };
      let q = supabase
        .from("transactions")
        .select(
          "id,transaction_type,amount,status,created_at,description,reference_number,balance_after,metadata",
        )
        .eq("wallet_id", wallet.id)
        .eq("member_id", member.id)
        .eq("organization_id", organizationId);
      if (reference) q = q.eq("reference_number", reference);
      const [entries, total] = await Promise.all([
        q
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(start, start + 20),
        supabase.rpc("member_pending_deposits", {
          p_org: organizationId,
          p_member: member.id,
          p_wallet: wallet.id,
        }),
      ]);
      if (
        entries.error ||
        !entries.data ||
        total.error ||
        total.data == null ||
        !Number.isFinite(Number(total.data))
      )
        throw Error("Wallet activity unavailable");
      return { rows: entries.data, pending: Number(total.data) };
    };
    const { rows, pending } = await history();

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
    return NextResponse.json(
      {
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
        transactions: rows.slice(0, 20),
        hasMore: rows.length > 20,
        savingsBreakdown: {
          personal: totals.personal_savings ?? null,
          programme: totals.programme_savings ?? null,
        },
        totalSavings:
          Number(totals.personal_savings || 0) +
          Number(totals.programme_savings || 0),
        activeSavingsPlans:
          totals.active_personal_savings ?? savingsPlans?.length ?? 0,
        pendingBalance: pending,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Wallet API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
