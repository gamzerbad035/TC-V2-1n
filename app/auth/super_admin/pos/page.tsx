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
async function manage(form: FormData) {
  "use server";
  const actor = await requirePlatformActor();
  const org = String(form.get("org")),
    action = String(form.get("operation"));
  const db = businessDatabase(),
    shared = createAdminClient();
  if (action === "remove") {
    const [business, coop] = await Promise.all([
      shared
        .from("business_portals")
        .select("portal_subdomain")
        .eq("id", org)
        .maybeSingle(),
      shared
        .from("organizations")
        .select("portal_subdomain")
        .eq("id", org)
        .maybeSingle(),
    ]);
    const slug = business.data?.portal_subdomain ?? coop.data?.portal_subdomain;
    if (!slug || String(form.get("confirmation")).trim() !== slug)
      redirect("/auth/super_admin/pos?error=1");
  }
  const { error } = await db.rpc("manage_pos_workspace", {
    p_org: org,
    p_actor: actor.userId,
    p_action: action,
    p_name: String(form.get("name") ?? ""),
  });
  redirect("/auth/super_admin/pos?" + (error ? "error=1" : "saved=1"));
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
  const [businesses, coops, subscriptions, plans, profiles] = await Promise.all(
    [
      shared
        .from("business_portals")
        .select("id,name,portal_subdomain")
        .order("name"),
      shared
        .from("organizations")
        .select("id,name,portal_subdomain")
        .in("status", ["active", "approved"])
        .order("name"),
      db
        .from("business_entitlements")
        .select("organization_id,plan,valid_until"),
      db.from("business_plans").select("code").order("branch_limit"),
      db.from("business_profiles").select("organization_id,name"),
    ],
  );
  if ([businesses, coops, subscriptions, plans, profiles].some((r) => r.error))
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
              The update could not be saved. Check the workspace, confirmation
              and form values.
            </p>
          )}
          {q.saved && <p role="status">Workspace updated.</p>}
        </section>
        <h2 className="text-xl font-semibold">POS workspaces</h2>
        {entries
          .filter((x) => active.has(x.id))
          .map((x) => {
            const profile = profiles.data?.find(
              (p) => p.organization_id === x.id,
            );
            const s = active.get(x.id)!;
            return (
              <div
                className="grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2"
                key={x.id}
              >
                <span>
                  {profile?.name ?? x.name} · {x.portal_subdomain}.{BASE_DOMAIN}
                </span>
                <span>
                  {s.plan} ·{" "}
                  {Date.parse(s.valid_until) > Date.now()
                    ? "Active"
                    : s.valid_until === "-infinity"
                      ? "Deleted"
                      : "Expired"}
                </span>
                {profile && (
                  <details>
                    <summary className="cursor-pointer font-medium">
                      Modify business name
                    </summary>
                    <form action={manage} className="mt-3 grid gap-2">
                      <input type="hidden" name="org" value={x.id} />
                      <input type="hidden" name="operation" value="rename" />
                      <label>
                        Trading name
                        <input
                          required
                          name="name"
                          maxLength={160}
                          defaultValue={profile.name}
                          className="block w-full rounded border p-2"
                        />
                      </label>
                      <button className="rounded border p-2">Save name</button>
                    </form>
                  </details>
                )}
                {s.valid_until !== "-infinity" && (
                  <details>
                    <summary className="cursor-pointer text-destructive">
                      Delete POS workspace
                    </summary>
                    <form action={manage} className="mt-3 grid gap-2">
                      <p className="text-sm">
                        This revokes online POS access. Sales history is
                        retained. Set a new subscription end date to restore
                        access.
                      </p>
                      <input type="hidden" name="org" value={x.id} />
                      <input type="hidden" name="operation" value="remove" />
                      <label>
                        Type {x.portal_subdomain} to confirm
                        <input
                          required
                          className="block w-full rounded border p-2"
                          name="confirmation"
                          autoComplete="off"
                        />
                      </label>
                      <button className="rounded bg-destructive p-2 text-white">
                        Confirm deletion
                      </button>
                    </form>
                  </details>
                )}
              </div>
            );
          })}
        {!subscriptions.data?.length && <p>No POS subscriptions yet.</p>}
      </main>
    </>
  );
}
