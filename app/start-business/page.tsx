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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
async function register(form: FormData) {
  "use server";
  const owner = await identity();
  if (!owner?.mfa || !businessDatabaseConfigured())
    redirect("/start-business?issue=access");
  const name = String(form.get("name") ?? "").trim(),
    slug = String(form.get("slug") ?? "")
      .trim()
      .toLowerCase();
  if (!name || name.length > 160 || !validCooperativeSubdomain(slug))
    redirect("/start-business?issue=name");
  const { data, error } = await createAdminClient().rpc(
    "register_business_portal",
    { p_owner: owner.user.id, p_name: name, p_slug: slug },
  );
  if (error || !data)
    redirect(
      "/start-business?issue=" + (error?.code === "23505" ? "taken" : "setup"),
    );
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
    <main className="mx-auto max-w-lg space-y-5 p-6 py-16">
      <a href="/">CoovantaOS</a>
      <h1 className="text-3xl font-semibold">Set up Business POS</h1>
      {q.expired && <p>That link expired. Request a fresh one.</p>}
      {q.issue && <p role="alert">{errors[q.issue]}</p>}
      {!businessDatabaseConfigured() ? (
        <p>
          Business registration will open when the POS database is connected.
        </p>
      ) : !owner ? (
        <>
          <p>Verify your email to choose your business address.</p>
          <BusinessEmail signup />
        </>
      ) : !owner.mfa ? (
        <BusinessMfa />
      ) : (
        <form action={register} className="grid gap-4">
          <label>
            Business name
            <Input
              required
              maxLength={160}
              name="name"
              defaultValue={previous?.data?.name}
            />
          </label>
          <label>
            Business address
            <Input
              required
              name="slug"
              minLength={3}
              maxLength={40}
              placeholder="kadumart"
              defaultValue={previous?.data?.portal_subdomain}
            />
            <small>.{BASE_DOMAIN}</small>
          </label>
          <Button>
            {previous?.data
              ? "Open business workspace"
              : "Create business workspace"}
          </Button>
        </form>
      )}
    </main>
  );
}
import { BusinessMfa } from "@/components/business/mfa";
