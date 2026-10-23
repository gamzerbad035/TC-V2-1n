import { walletMode } from "@/lib/cooperative-wallet";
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

  // Check if user is org admin — use adminClient to bypass RLS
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

  // Get or create cooperative wallet
  let { data: wallet, error: walletError } = await adminClient
    .from("cooperative_wallets")
    .select("*")
    .eq("organization_id", organization.id)
    .maybeSingle();

  if (walletError)
    throw new Error(
      "Wallet balances could not be loaded. Refresh before continuing.",
    );
  const [{ data: liveFunds, error: fundsError }, { data: liveOperations }] =
    await Promise.all([
      adminClient.rpc("cooperative_funds_summary", { p_org: organization.id }),
      adminClient
        .from("cooperative_wallet_operations")
        .select("id,reference,kind,status,amount")
        .eq("organization_id", organization.id)
        .order("created_at", { ascending: false })
        .limit(25),
    ]);
  const { data: intents } = await adminClient
    .from("cooperative_payment_intents")
    .select("id,reference,amount")
    .eq("organization_id", organization.id)
    .eq("created_by", user.id)
    .order("created_at", { ascending: false })
    .limit(5);
  // Get recent transactions
  let { data: transactions } = await adminClient
    .from("transactions")
    .select("*, members(full_name, member_id)")
    .eq("organization_id", organization.id)
    .eq("wallet_id", wallet?.id || "00000000-0000-0000-0000-000000000000")
    .order("created_at", { ascending: false })
    .limit(20);

  const { data: testWallet, error: testError } = await adminClient.rpc(
    "test_wallet_summary",
    { p_org: organization.id, p_member: null },
  );
  const { data: gateway } = await adminClient
    .from("paystack_settings")
    .select("public_key,is_enabled")
    .eq("organization_id", organization.id)
    .maybeSingle();
  const unverifiedTestReferences =
    !testError &&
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
  const mode = await walletMode(organization.id);
  let operations = liveOperations;
  let funds = liveFunds;
  if (mode === "test") {
    if (testError)
      throw Error("Wallet balance is unavailable. Please refresh.");
    wallet = {
      ...wallet,
      ...testWallet,
      total_loans_disbursed: 0,
      total_repayments_received: 0,
    };
    funds = {
      member_wallet_funds: testWallet.member_wallet_funds,
      pending_payouts: testWallet.pending_payouts,
      personal_savings: 0,
      programme_savings: 0,
    };
    transactions = (testWallet.transactions || []).map((entry: any) => ({
      ...entry,
      reference_number: entry.reference,
      metadata: { direction: entry.direction },
      description:
        entry.transaction_type === "deposit"
          ? "Paystack deposit"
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

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            Cooperative Wallet
          </h1>
          <p className="text-gray-600">
            Manage your cooperative's funds and transactions
          </p>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Members’ wallet funds",
              value: funds?.member_wallet_funds,
            },
            { label: "Personal savings", value: funds?.personal_savings },
            {
              label: "Programme savings held",
              value: funds?.programme_savings,
            },
            { label: "Payouts reserved", value: funds?.pending_payouts },
          ].map((item) => (
            <Card key={item.label}>
              <CardContent className="pt-5">
                <p className="text-xs text-slate-500">{item.label}</p>
                <p className="mt-2 text-xl font-semibold">
                  {fundsError && mode !== "test"
                    ? "Unavailable"
                    : formatCurrency(Number(item.value || 0))}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="mb-6 text-xs leading-6 text-slate-500">
          Member funds and programme savings are shown for oversight. They are
          separate from the cooperative’s available operating balance and are
          not added to it.
        </p>
        {/* Wallet Balance Card */}
        <Card className="mb-8 bg-gradient-to-br from-emerald-600 to-emerald-700 text-white">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardDescription className="text-emerald-100">
                  Available cooperative balance
                </CardDescription>
                <CardTitle className="text-4xl font-bold mt-2">
                  {formatCurrency(wallet?.balance || 0)}
                </CardTitle>
              </div>
              <div className="p-4 bg-white/20 rounded-full">
                <Building2 className="h-10 w-10" />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
              <div className="bg-white/10 rounded-lg p-3">
                <p className="text-emerald-100 text-sm">Total Deposits</p>
                <p className="text-xl font-semibold">
                  {formatCurrency(wallet?.total_deposits || 0)}
                </p>
              </div>
              <div className="bg-white/10 rounded-lg p-3">
                <p className="text-emerald-100 text-sm">Total Withdrawals</p>
                <p className="text-xl font-semibold">
                  {formatCurrency(wallet?.total_withdrawals || 0)}
                </p>
              </div>
              <div className="bg-white/10 rounded-lg p-3">
                <p className="text-emerald-100 text-sm">Loans Disbursed</p>
                <p className="text-xl font-semibold">
                  {formatCurrency(wallet?.total_loans_disbursed || 0)}
                </p>
              </div>
              <div className="bg-white/10 rounded-lg p-3">
                <p className="text-emerald-100 text-sm">Repayments Received</p>
                <p className="text-xl font-semibold">
                  {formatCurrency(wallet?.total_repayments_received || 0)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Actions - now 3 columns */}
        <div className="mb-8">
          <CooperativeWalletActions
            organizationId={organization.id}
            walletBalance={Number(wallet?.balance || 0)}
            unverifiedTestReferences={unverifiedTestReferences}
            operations={operations || []}
            intents={(intents || []).filter(
              (i) =>
                !(operations || []).some(
                  (o) => o.id === i.id && o.status === "completed",
                ),
            )}
          />
        </div>

        <div className="mb-8">
          <CooperativeReceivingAccount organizationId={organization.id} />
        </div>
        <div className="mb-8">
          <BankTransferReceipts />
        </div>
        {/* Recent Transactions */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <History className="h-5 w-5" />
              <CardTitle>Recent Cooperative Transactions</CardTitle>
            </div>
            <CardDescription>
              Latest entries for the cooperative operating wallet
            </CardDescription>
          </CardHeader>
          <CardContent>
            {transactions && transactions.length > 0 ? (
              <div className="space-y-3">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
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
