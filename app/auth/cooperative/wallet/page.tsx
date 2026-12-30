import { liveProgrammeSavings } from "@/lib/reporting/load";
import Link from "@/components/shared/navigation-link";
import { getAdminSession } from "@/lib/admin-auth";
import { cooperativeWalletSnapshot } from "@/lib/cooperative-wallet-snapshot";
import { CooperativeReceivingAccount } from "@/components/cooperative/receiving-account";
import { BankTransferReceipts } from "@/components/cooperative/bank-receipts";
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
import { Badge } from "@/components/ui/badge";
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  History,
  Send,
} from "lucide-react";
import { CooperativeWalletActions } from "@/components/cooperative/wallet-actions";

export const dynamic = "force-dynamic";

export default async function CooperativeWalletPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { organizationId } = await getAdminSession();
  // Get organization
  const { data: organization } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", organizationId)
    .maybeSingle();

  if (!organization) redirect("/auth/login");

  const snapshot = await cooperativeWalletSnapshot(organization.id);
  const mode = snapshot.mode;
  let wallet: Record<string, any> = snapshot.wallet;
  const [
    { data: liveFunds, error: fundsError },
    { data: liveOperations, error: operationsError },
    programmeSavings,
  ] = await Promise.all([
    mode === "test"
      ? { data: null, error: null }
      : adminClient.rpc("cooperative_funds_summary", {
          p_org: organization.id,
        }),
    mode === "test"
      ? { data: [], error: null }
      : adminClient
          .from("cooperative_wallet_operations")
          .select("id,reference,kind,status,amount")
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .limit(25),
    mode === "live"
      ? liveProgrammeSavings(adminClient, organization.id).catch(() => null)
      : null,
  ]);
  const { data: intents, error: intentsError } = await adminClient
    .from("cooperative_payment_intents")
    .select("id,reference,amount")
    .eq("organization_id", organization.id)
    .eq("created_by", user.id)
    .order("created_at", { ascending: false })
    .limit(5);
  // Get recent transactions
  let { data: transactions, error: activityError } =
    mode === "test"
      ? { data: [], error: null }
      : await adminClient
          .from("transactions")
          .select("*, members(full_name, member_id)")
          .eq("organization_id", organization.id)
          .eq("wallet_id", wallet?.id || "00000000-0000-0000-0000-000000000000")
          .order("created_at", { ascending: false })
          .limit(20);

  const testWallet = mode === "test" ? snapshot.wallet : null;
  const { data: gateway } = await adminClient
    .from("paystack_settings")
    .select("public_key,is_enabled,managed_by_platform")
    .eq("organization_id", organization.id)
    .maybeSingle();
  const unverifiedTestReferences =
    mode === "test" &&
    gateway?.is_enabled &&
    gateway.public_key?.startsWith("pk_test_")
      ? (intents || [])
          .filter(
            (intent) =>
              !(testWallet?.entries || []).some(
                (entry: { reference: string }) =>
                  entry.reference === intent.reference,
              ),
          )
          .map((intent) => intent.reference)
      : [];
  let operations = liveOperations;
  let funds = { ...liveFunds, programme_savings: programmeSavings };
  if (mode === "test") {
    wallet = {
      ...wallet,
      ...testWallet,
      total_loans_disbursed: 0,
      total_repayments_received: 0,
    };
    funds = {
      member_wallet_funds: snapshot.wallet.member_wallet_funds,
      pending_payouts: snapshot.wallet.pending_payouts,
      personal_savings: snapshot.wallet.member_savings_funds,
      programme_savings: snapshot.wallet.programme_savings_funds,
    };
    transactions = (snapshot.wallet.transactions || []).map((entry: any) => ({
      ...entry,
      reference_number: entry.reference,
      metadata: { direction: entry.direction },
      description:
        entry.transaction_type === "deposit"
          ? "Wallet deposit"
          : entry.transaction_type === "transfer"
            ? "Transfer to member"
            : "Bank withdrawal",
    }));
    const testOps = await adminClient
      .from("test_wallet_operations")
      .select("id,reference,kind,status,amount")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(25);
    if (testOps.error) throw Error("Wallet activity is unavailable.");
    operations = testOps.data;
  }
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <CooperativeNav
        user={user}
        organization={organization}
        pendingCount={0}
      />

      <main className="fy-root mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              Cooperative wallet
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Operating funds and incoming bank transfers
            </p>
          </div>
          <Link
            href="/auth/cooperative/settings?tab=payment"
            className="fy-primary fy-ghost"
          >
            Payment settings
          </Link>
        </header>
        {mode === "test" && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            Test mode · These balances are simulated. Do not send real money.
          </p>
        )}
        <section className="fy-hero relative overflow-hidden rounded-[22px] bg-[#062363] px-5 py-6 text-white sm:px-7">
          <div className="flex items-center justify-between text-sm text-blue-100">
            {mode==="test" ? "Simulated operating balance" : "Available operating balance"}
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{mode==="test"?"TEST · No real funds":"LIVE · NGN"}</span>
          </div>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-4xl">
            {formatCurrency(wallet.balance)}
          </p>
          <dl className="mt-6 grid gap-4 border-t border-white/20 pt-5 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Deposits", wallet.total_deposits],
              ["Withdrawals", wallet.total_withdrawals],
              ...(mode === "live"
                ? [
                    ["Loans disbursed", wallet.total_loans_disbursed],
                    ["Repayments received", wallet.total_repayments_received],
                  ]
                : []),
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-blue-100">{label}</dt>
                <dd className="mt-1 font-semibold tabular-nums [overflow-wrap:anywhere]">
                  {formatCurrency(Number(value || 0))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        {(operationsError || intentsError) && (
          <p role="alert">
            Some payment requests are unavailable. Refresh before trying again.
          </p>
        )}
        <div className="mb-8">
          <CooperativeWalletActions
            organizationId={organization.id}
            walletBalance={Number(wallet?.balance || 0)}
            mode={mode}
            managed={!!gateway?.managed_by_platform}
            unverifiedTestReferences={unverifiedTestReferences}
            operations={operations || []}
            intents={(intents || [])
              .filter(
                (i) =>
                  mode !== "test" ||
                  !(testWallet?.entries || []).some(
                    (entry: { reference: string }) =>
                      entry.reference === i.reference,
                  ),
              )
              .filter(
                (i) =>
                  !(operations || []).some(
                    (o) => o.id === i.id && o.status === "completed",
                  ),
              )}
          />
        </div>

        <div className="mb-8">
          <section className="rounded-[20px] border bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">Funds held separately</h2>
              <Link
                href="/auth/cooperative/deposits"
                className="text-sm font-medium text-blue-700"
              >
                Member transactions →
              </Link>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              These funds are excluded from the available operating balance.
            </p>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["Member wallets", funds?.member_wallet_funds],
                ["Personal savings", funds?.personal_savings],
                ["Programme savings", funds?.programme_savings],
                ["Reserved payouts", funds?.pending_payouts],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums text-[#062363] [overflow-wrap:anywhere]">
                    {fundsError || value == null
                      ? "Unavailable"
                      : formatCurrency(Number(value))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <div className="mt-6">
            <CooperativeReceivingAccount
              organizationId={organization.id}
              compact
            />
          </div>
        </div>
        <div id="receipts" className="scroll-mt-24">
          <BankTransferReceipts />
        </div>
        {/* Recent Transactions */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <History className="h-5 w-5" />
              <CardTitle>Operating wallet activity</CardTitle>
            </div>
            <CardDescription>
              Latest entries for the cooperative operating wallet
            </CardDescription>
          </CardHeader>
          <CardContent>
            {activityError ? (
              <p role="alert">
                Wallet history is unavailable. Refresh to retry.
              </p>
            ) : transactions && transactions.length > 0 ? (
              <div className="space-y-3">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-4 bg-gray-50 [overflow-wrap:anywhere] rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-full ${
                          tx.transaction_type === "deposit" ||
                          tx.transaction_type === "cooperative_deposit" ||
                          tx.transaction_type === "loan_repayment"
                            ? "bg-green-100"
                            : tx.transaction_type === "loan_disbursement"
                              ? "bg-blue-100"
                              : "bg-red-100"
                        }`}
                      >
                        {tx.transaction_type === "deposit" ||
                        tx.transaction_type === "cooperative_deposit" ||
                        tx.transaction_type === "loan_repayment" ? (
                          <ArrowDownLeft className="h-4 w-4 text-green-600" />
                        ) : tx.transaction_type === "loan_disbursement" ? (
                          <Send className="h-4 w-4 text-blue-600" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4 text-red-600" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium capitalize">
                          {tx.transaction_type.replace(/_/g, " ")}
                        </p>
                        <p className="text-sm text-gray-500">
                          {tx.members?.full_name ||
                            tx.metadata?.admin_name ||
                            "System"}
                          {tx.members?.member_id &&
                            ` • ${tx.members.member_id}`}
                        </p>
                        <p className="text-xs text-gray-400">
                          {new Date(tx.created_at).toLocaleDateString("en-NG", {
                            timeZone: "Africa/Lagos",
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p
                        className={`font-semibold ${
                          tx.transaction_type === "deposit" ||
                          tx.transaction_type === "cooperative_deposit" ||
                          tx.transaction_type === "loan_repayment"
                            ? "text-green-600"
                            : tx.transaction_type === "loan_disbursement"
                              ? "text-blue-600"
                              : "text-red-600"
                        }`}
                      >
                        {tx.transaction_type === "deposit" ||
                        tx.transaction_type === "cooperative_deposit" ||
                        tx.transaction_type === "loan_repayment"
                          ? "+"
                          : "-"}
                        {formatCurrency(tx.amount)}
                      </p>
                      <Badge
                        variant={
                          tx.status === "completed" ? "default" : "secondary"
                        }
                      >
                        {tx.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <Wallet className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900">
                  No transactions yet
                </h3>
                <p className="text-gray-500">
                  Transactions will appear here once they are made
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
