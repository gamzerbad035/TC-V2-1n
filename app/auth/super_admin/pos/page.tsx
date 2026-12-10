import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePlatformActor } from "@/lib/console/page-access";
import { createAdminClient } from "@/lib/supabase/server";
import {
  businessDatabase,
  businessDatabaseConfigured,
} from "@/lib/business/database";
import { BASE_DOMAIN } from "@/lib/cooperative-domain-policy";
import { OwnerNav } from "@/components/owner/owner-nav";
async function update(form: FormData) {
  "use server";
  const actor = await requirePlatformActor();
  const org = String(form.get("org")),
    plan = String(form.get("plan")),
    end = String(form.get("end"));
  if (!/^\d{4}-\d\d-\d\d$/.test(end) || !Number.isFinite(Date.parse(end)))
    redirect("/auth/super_admin/pos?error=1");
  const shared = createAdminClient(),
    db = businessDatabase();
  const [standalone, coop] = await Promise.all([
    shared
      .from("business_portals")
      .select("owner_id")
      .eq("id", org)
      .maybeSingle(),
    shared
      .from("organization_admins")
      .select("user_id")
      .eq("organization_id", org)
      .eq("is_primary", true)
      .eq("status", "active")
      .maybeSingle(),
  ]);
  const owner = standalone.data?.owner_id ?? coop.data?.user_id;
  if (standalone.error || coop.error || !owner)
    redirect("/auth/super_admin/pos?error=1");
  const result = await db.rpc("set_business_subscription", {
    p_org: org,
    p_owner: owner,
    p_actor: actor.userId,
    p_plan: plan,
    p_end: end,
  });
  redirect("/auth/super_admin/pos?" + (result.error ? "error=1" : "saved=1"));
}
export default async function PosAdmin({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { user } = await requirePlatformActor();
  const q = await searchParams;
  if (!businessDatabaseConfigured())
    return (
      <main className="p-8">
        <Link href="/auth/super_admin">Cooperatives</Link>
        <h1>Business POS</h1>
        <p>Connect the Business Operations database to manage subscriptions.</p>
      </main>
    );
  const shared = createAdminClient(),
    db = businessDatabase();
  const [businesses, coops, subscriptions, plans] = await Promise.all([
    shared
      .from("business_portals")
      .select("id,name,portal_subdomain")
      .order("name"),
    shared
      .from("organizations")
      .select("id,name,portal_subdomain")
      .in("status", ["active", "approved"])
      .order("name"),
    db.from("business_entitlements").select("organization_id,plan,valid_until"),
    db.from("business_plans").select("code").order("branch_limit"),
  ]);
  if ([businesses, coops, subscriptions, plans].some((r) => r.error))
    throw Error("Business administration is temporarily unavailable.");
  const entries = [...(businesses.data ?? []), ...(coops.data ?? [])];
  const active = new Map(
    subscriptions.data?.map((s) => [s.organization_id, s]),
  );
  return (
    <>
      <OwnerNav user={user} pendingCount={0} />
      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <nav>
          <Link className="underline" href="/auth/super_admin">
            Cooperatives
          </Link>{" "}
          / Business POS
        </nav>
        <h1 className="text-3xl font-semibold">Business POS administration</h1>
        <section className="rounded-xl border p-5">
          <h2 className="font-semibold">Manage a POS subscription</h2>
          <form className="mt-4 flex flex-wrap items-end gap-4" action={update}>
            <label>
              Business or cooperative
              <select name="org" required className="block max-w-xs border p-2">
                {entries.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.portal_subdomain}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Plan
              <select className="block border p-2" name="plan" required>
                {plans.data?.map((p) => (
                  <option key={p.code}>{p.code}</option>
                ))}
              </select>
            </label>
            <label>
              Last day of access
              <input
                type="date"
                required
                className="block border p-2"
                name="end"
              />
            </label>
            <button className="rounded bg-primary p-2 text-primary-foreground">
              Save subscription
            </button>
          </form>
          {q.error && (
            <p role="alert">
              Unable to update access. Check the owner, plan and date.
            </p>
          )}
          {q.saved && <p role="status">Subscription saved.</p>}
        </section>
        <h2 className="text-xl font-semibold">POS workspaces</h2>
        {entries
          .filter((x) => active.has(x.id))
          .map((x) => {
            const s = active.get(x.id)!;
            return (
              <div
                className="flex flex-wrap justify-between gap-2 border-b py-2"
                key={x.id}
              >
                <span>
                  {x.name} · {x.portal_subdomain}.{BASE_DOMAIN}
                </span>
                <span>
                  {s.plan} ·{" "}
                  {Date.parse(s.valid_until) > Date.now()
                    ? "Active"
                    : "Expired"}
                </span>
              </div>
            );
          })}
        {!subscriptions.data?.length && <p>No POS subscriptions yet.</p>}
      </main>
    </>
  );
}
