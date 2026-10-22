import { redirect } from "next/navigation";
import { getBrowserAccount } from "@/lib/browser-account";
import { ExistingAccount } from "@/components/auth/existing-account";
import { SessionRecovery } from "@/components/auth/session-recovery";
export default async function AccountPage() {
  let account;
  try {
    account = await getBrowserAccount();
  } catch {
    return <SessionRecovery />;
  }
  if (!account) redirect("/auth/login");
  if (account.href !== "/account") redirect(account.href);
  return <ExistingAccount account={account} />;
}
