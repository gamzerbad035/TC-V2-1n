import { redirect } from "next/navigation";
import { getBrowserAccount } from "@/lib/browser-account";
import { ExistingAccount } from "@/components/auth/existing-account";
export default async function AccountPage() {
  const account = await getBrowserAccount();
  if (!account) redirect("/auth/login");
  if (account.href !== "/account") redirect(account.href);
  return <ExistingAccount account={account} />;
}
