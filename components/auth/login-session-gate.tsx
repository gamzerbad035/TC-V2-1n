import { getBrowserAccount } from "@/lib/browser-account";
import { ExistingAccount } from "@/components/auth/existing-account";
import { SessionRecovery } from "@/components/auth/session-recovery";
import type { AccountPortal } from "@/lib/browser-account-policy";

export async function LoginSessionGate({
  children,
  portal,
}: {
  children: React.ReactNode;
  portal?: AccountPortal;
}) {
  let account;
  try {
    account = await getBrowserAccount();
  } catch {
    return <SessionRecovery />;
  }
  if (
    account &&
    (account.ready ||
      !portal ||
      (account.portal !== portal &&
        !(account.portal === "native" && portal === "staff")))
  )
    return <ExistingAccount account={account} />;
  return children;
}
