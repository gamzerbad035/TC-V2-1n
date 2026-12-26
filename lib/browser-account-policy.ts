export type AccountPortal = "platform" | "cooperative" | "staff" | "member";
export type BrowserAccount = {
  portal: AccountPortal | "native";
  label: string;
  href: string;
  ready: boolean;
  email?: string;
  cooperativeId?: string;
};

export const loginPortals: Record<string, AccountPortal> = {
  "/api/auth/cooperative-login": "cooperative",
  "/api/super_admin/login": "platform",
  "/api/staff/login": "staff",
  "/api/staff/unified-login": "staff",
  "/api/member/login": "member",
  "/api/member/auth/login": "member",
};
// New applicants have no portal session. The route verifies the email challenge
// before calling Prembly and is only available on the designated sandbox preview.
export function sandboxRegistrationPaths(
  environment = process.env.VERCEL_ENV,
  branch = process.env.VERCEL_GIT_COMMIT_REF,
): string[] {
  return environment === "preview" && branch === "feat/cooperative-verification"
    ? ["/api/cooperative/registration-identity"]
    : [];
}
export const registrationApis = new Set([
  "/api/cooperative/register",
  "/api/cooperative/registration-email",
  ...sandboxRegistrationPaths(),
  "/api/member/signup",
  "/api/member/auth/register",
]);

// Only an unfinished MFA flow for the same native identity may resubmit credentials.
export function mayContinueSignIn(
  account: BrowserAccount,
  portal: AccountPortal,
  body: Record<string, unknown>,
) {
  if (!body || typeof body !== "object") return false;
  if (account.ready) return false;
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (portal === "cooperative")
    return (
      account.portal === portal &&
      typeof body.cooperativeId === "string" &&
      body.cooperativeId.trim().toUpperCase() === account.cooperativeId
    );
  return (
    (account.portal === portal ||
      (account.portal === "native" && portal === "staff")) &&
    !!email &&
    email === account.email
  );
}
