import Link from "@/components/shared/navigation-link"
import { requirePlatformActor } from "@/lib/console/page-access";
import { PageHeading } from "@/components/console/page-heading";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { OrganizationsList } from "@/components/owner/organizations-list";
import { billingMode, platformInvoices } from "@/lib/platform-invoices";
import {
  effectiveTerm,
  registrationReceipts,
  readyForCheck,
} from "@/lib/platform-billing";
export const dynamic = "force-dynamic";
export default async function OrganizationsPage() {
  const { user } = await requirePlatformActor();
  const db = createAdminClient();
  const [orgs, usage, payments,drafts] = await Promise.all([
    db
      .from("organizations")
      .select(
        "id,name,cooperative_id,status,portal_subdomain,subscription_plan,subscription_end_date,scheduled_subscription_plan,scheduled_subscription_start,scheduled_subscription_end,email,phone",
      )
      .order("created_at", { ascending: false }),
    db.rpc("cooperative_member_usage", { p_org: null }),
    platformInvoices(),
    db.from("cooperative_registration_drafts").select("email,stage,snapshot,updated_at,expires_at",{count:"exact"})
      .gt("expires_at",new Date().toISOString()).order("updated_at",{ascending:false}).limit(100),
  ]);
  if (orgs.error) throw Error("Unable to load cooperatives. Please retry.");
  const requests=await db.from("enrolment_settings").select("organization_id,request_kind,requested_at").not("request_kind","is",null).order("requested_at")
  const receipt = registrationReceipts(payments, billingMode);
  const now = Date.now();
  const rows = orgs.data.map((o) => ({
    ...effectiveTerm(o, now),
    ready: readyForCheck(o, receipt(o)),
  }));
  return (
    <div className="min-h-screen">
      <OwnerNav user={user} pendingCount={rows.filter((o) => o.ready).length} />
      <main className="mx-auto space-y-5 pb-24">
        <PageHeading
          eyebrow="Workspace"
          title="Cooperatives"
          description="Manage cooperative profiles, portal access and member capacity."
        />
        {requests.error?<p role="alert">Payment requests unavailable. Refresh to retry.</p>:!!requests.data?.length&&<section className="rounded-2xl border bg-white p-5 text-sm"><h2 className="mb-3 font-semibold">Payment requests · {requests.data.length}</h2>{requests.data.map(x=><Link key={x.organization_id} className="flex flex-wrap justify-between gap-2 border-t py-3 text-blue-800" href={"/auth/super_admin/organizations/"+x.organization_id}><strong>{rows.find(o=>o.id===x.organization_id)?.name}</strong><span>{x.request_kind==="managed"?"Managed setup":"Move to own gateway"} · Review →</span></Link>)}</section>}
        {usage.error && (
          <p role="alert" className="text-sm text-amber-800">
            Member usage could not be loaded. Refresh to retry.
          </p>
        )}
        <details className="rounded-2xl border bg-white p-5 text-sm">
          <summary className="cursor-pointer font-semibold">Unfinished applications · {drafts.count??"Unavailable"}</summary>
          <p className="my-3 text-slate-600">Latest 100 verified drafts. Each expires 14 days after its last save. Submitted applications appear below.</p>
          {drafts.data?.map(row=><div className="grid gap-2 border-t py-3 md:grid-cols-3" key={row.email}>
            <div className="break-words"><strong>{row.snapshot.orgName||"New cooperative"}</strong><p>{row.email}</p></div>
            <span>Step {row.stage} of 5 · {row.snapshot.selectedPlan?.replace("_"," ")}</span>
            <span>Saved {new Date(row.updated_at).toLocaleDateString("en-GB",{timeZone:"Africa/Lagos"})}</span>
          </div>)}
        </details>
        <OrganizationsList
          organizations={rows}
          memberUsage={Object.fromEntries(
            (usage.data || []).map((r: any) => [r.organization_id, r]),
          )}
        />
      </main>
    </div>
  );
}
