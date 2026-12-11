import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { cooperativeMfaSatisfied } from "@/lib/cooperative-access";
import {
  BASE_DOMAIN,
  validCooperativeSubdomain,
  localHost,
} from "@/lib/cooperative-domain-policy";
import { currentHost } from "@/lib/tenant-host";
import {
  businessDatabase,
  businessDatabaseConfigured,
} from "@/lib/business/database";
import { BusinessEmail } from "@/components/business/access";
import Link from "next/link";
import { Logo } from "@/components/landing/logo";
import { WorkspaceForm } from "@/components/business/workspace-form";
import { BusinessMfa } from "@/components/business/mfa";

async function identity() {
  const host = await currentHost();
  if (!localHost(host) && ![BASE_DOMAIN, "www." + BASE_DOMAIN].includes(host))
    return null;
  const native = await createClient();
  const {
    data: { user },
  } = await native.auth.getUser();
  if (!user?.email_confirmed_at) return null;
  return { user, mfa: await cooperativeMfaSatisfied(native, user) };
}
async function register(_state: string, form: FormData): Promise<string> {
  "use server";
  const owner = await identity();
  if (!owner?.mfa || !businessDatabaseConfigured())
    redirect("/start-business?issue=access");
  const name = String(form.get("name") ?? "").trim(),
    slug = String(form.get("slug") ?? "")
      .trim()
      .toLowerCase();
  if (!name || name.length > 160 || !validCooperativeSubdomain(slug))
    return "Enter a business name and valid workspace address.";
  const { data, error } = await createAdminClient().rpc(
    "register_business_portal",
    { p_owner: owner.user.id, p_name: name, p_slug: slug },
  );
  if (error || !data)
    return error?.code === "23505"
      ? "That address was just reserved. Please choose another."
      : "Setup could not finish. Try again with the same account.";
  const activation = await businessDatabase().rpc("activate_business_trial", {
    p_org: data.id,
    p_owner: owner.user.id,
    p_started: data.created_at,
  });
  if (activation.error) redirect("/start-business?issue=setup");
  redirect("https://" + data.portal_subdomain + "." + BASE_DOMAIN + "/");
}
export default async function Start({
  searchParams,
}: {
  searchParams: Promise<{ issue?: string; expired?: string }>;
}) {
  const owner = await identity(),
    q = await searchParams;
  const previous = owner?.mfa
    ? await createAdminClient()
        .from("business_portals")
        .select("name,portal_subdomain")
        .eq("owner_id", owner.user.id)
        .maybeSingle()
    : null;
  const errors: Record<string, string> = {
    taken: "That address is already reserved. Choose another.",
    name: "Use a business name and a valid address of 3–40 letters, digits or hyphens.",
    setup: "Setup could not finish. Retry with the same account.",
    access: "Business registration is unavailable.",
  };
  return (
    <main className="min-h-screen bg-muted/40 px-4 py-8 sm:px-8 lg:py-14">
      <div className="mx-auto max-w-5xl">
        <Link href="/" aria-label="CoovantaOS home" className="inline-flex">
          <Logo />
        </Link>
        <div className="mt-8 grid overflow-hidden rounded-3xl border border-border bg-background shadow-sm md:grid-cols-[0.85fr_1.15fr]">
          <aside className="bg-primary p-7 text-primary-foreground sm:p-10">
            <p className="text-sm font-semibold">Business POS</p>
            <h1 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Set up your business workspace
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-relaxed opacity-90">
              Give your team one address for sales, stock and receipts across
              your branches.
            </p>
            <ol className="mt-8 space-y-3 border-t border-current/25 pt-6 text-sm">
              <li aria-current={!owner ? "step" : undefined}>
                1. Verify your email
              </li>
              <li aria-current={owner?.mfa ? "step" : undefined}>
                2. Choose your workspace address
              </li>
            </ol>
          </aside>
          <section className="min-w-0 p-7 sm:p-10">
            <h2 className="text-2xl font-semibold tracking-tight">
              {!owner
                ? "Verify your email"
                : !owner.mfa
                  ? "Confirm your identity"
                  : previous?.data
                    ? "Your workspace"
                    : "Business details"}
            </h2>
            <p className="mb-6 mt-2 text-sm leading-relaxed text-muted-foreground">
              {!owner
                ? "We’ll send a one-time code to the email you use for your business."
                : !owner.mfa
                  ? "Enter the code from your authenticator app."
                  : previous?.data
                    ? "Continue to your existing business."
                    : "Choose a name customers recognise and an address your team can remember."}
            </p>
            {q.expired && (
              <p role="status">
                That link expired. Request a verification code to continue.
              </p>
            )}
            {q.issue && errors[q.issue] && (
              <p role="alert">{errors[q.issue]}</p>
            )}
            {!businessDatabaseConfigured() ? (
              <p>Business registration is temporarily unavailable.</p>
            ) : !owner ? (
              <BusinessEmail signup />
            ) : !owner.mfa ? (
              <BusinessMfa />
            ) : (
              <WorkspaceForm
                action={register}
                domain={BASE_DOMAIN}
                existing={previous?.data}
              />
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
