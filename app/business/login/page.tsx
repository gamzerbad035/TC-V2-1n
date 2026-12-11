import { redirect } from "next/navigation";
import { requestTenant } from "@/lib/tenant-host";
import { businessAccess, cashierAccess } from "@/lib/business/server";
import { createClient } from "@/lib/supabase/server";
import { cooperativeMfaSatisfied } from "@/lib/cooperative-access";
import { BusinessEmail } from "@/components/business/access";
import { BusinessMfa } from "@/components/business/mfa";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  const tenant = await requestTenant();
  if (tenant?.kind !== "business") redirect("/auth/login");
  if (await businessAccess()) redirect("/business");
  if (await cashierAccess()) redirect("/business/register");
  const auth = await createClient(),
    {
      data: { user },
    } = await auth.auth.getUser();
  return (
    <main className="mx-auto max-w-md space-y-4 p-6 py-16">
      <p>CoovantaOS Business POS</p>
      <h1 className="text-3xl font-bold">{tenant.name}</h1>
      {(await searchParams).expired && <p>That sign-in link expired.</p>}
      {!user ? (
        <BusinessEmail />
      ) : !(await cooperativeMfaSatisfied(auth, user)) ? (
        <BusinessMfa />
      ) : (
        <p>
          Your account does not have active POS access to this business. Contact
          its administrator.
        </p>
      )}
    </main>
  );
}
