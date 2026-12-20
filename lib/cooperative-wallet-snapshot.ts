import { createAdminClient } from "@/lib/supabase/server";
import { walletMode } from "@/lib/cooperative-wallet";
/** Current-mode ledger selection shared by dashboard and wallet screens. */
async function walletSnapshot(
  organizationId: string,
  memberId?: string,
): Promise<{
  mode: "test" | "live";
  wallet: Record<string, any> & { balance: number };
}> {
  const mode = await walletMode(organizationId),
    db = createAdminClient();
  let result;
  if (mode === "test")
    result = await db.rpc("test_wallet_summary", {
      p_org: organizationId,
      p_member: memberId || null,
    });
  else {
    let q = db
      .from(memberId ? "member_wallets" : "cooperative_wallets")
      .select("*")
      .eq("organization_id", organizationId);
    if (memberId) q = q.eq("member_id", memberId);
    result = await q.maybeSingle();
  }
  if (result.error || (!result.data && mode === "test"))
    throw Error("Wallet balance is unavailable. Please refresh.");
  let wallet: Record<string, any> = result.data || {
    balance: 0,
    total_deposits: 0,
    total_withdrawals: 0,
  };
  if (memberId && mode === "test")
    wallet = {
      balance: wallet.balance,
      total_deposits: wallet.total_deposits,
      total_withdrawals: wallet.total_withdrawals,
      member_id: memberId,
      organization_id: organizationId,
      transactions: wallet.transactions || [],
    };
  const raw = wallet.balance;
  if (
    !(
      typeof raw === "number" ||
      (typeof raw === "string" && raw.trim() !== "")
    ) ||
    !Number.isFinite(Number(raw))
  )
    throw Error("Wallet balance is unavailable. Please refresh.");
  return { mode, wallet: { ...wallet, balance: Number(raw) } };
}
export const cooperativeWalletSnapshot = (organizationId: string) =>
  walletSnapshot(organizationId);
export const memberWalletSnapshot = (
  organizationId: string,
  memberId: string,
) => walletSnapshot(organizationId, memberId);
export function snapshotTransactions(wallet: Record<string, any>) {
  return (wallet.transactions || []).map((entry: any) => ({
    ...entry,
    reference_number: entry.reference,
    metadata: { direction: entry.direction },
    description: entry.description || entry.transaction_type,
  }));
}
