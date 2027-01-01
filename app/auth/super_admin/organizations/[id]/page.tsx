import {enrolment} from "@/lib/enrolment"
import { BusinessSummary } from "@/components/owner/business-summary";
import { CacReview } from "@/components/owner/cac-review";
import { CooperativePortalEditor } from "@/components/owner/cooperative-portal-editor";
import { ArrowLeft, ArrowUpRight, Building2, Globe2, Landmark, Files, LayoutGrid } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { cooperativeProfileFields, profileLabels } from "@/lib/cooperative-profile";
import { notFound } from "next/navigation";
import { requirePlatformActor } from "@/lib/console/page-access";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { CooperativeProfileEditor } from "@/components/owner/cooperative-profile-editor";
import { CooperativePaymentEditor } from "@/components/owner/cooperative-payment-editor";
import Link from "@/components/shared/navigation-link";
export const dynamic = "force-dynamic";
export default async function CooperativeAdministration({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requirePlatformActor();
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  const db = createAdminClient();
  const [org, settings, setup, accounts, members, branches, owners] = await Promise.all([
    db.from("organizations").select(["id","cooperative_id","status","subscription_plan","subscription_status","subscription_end_date","portal_subdomain",...cooperativeProfileFields].join(",")).eq("id", id).maybeSingle(),
    db
      .from("paystack_settings")
      .select("public_key,is_enabled,managed_by_platform")
      .eq("organization_id", id)
      .maybeSingle(),
    db
      .from("cooperative_receiving_setup")
      .select("status")
      .eq("organization_id", id)
      .maybeSingle(),
    db
      .from("cooperative_receiving_accounts")
      .select("status,account_number,account_name,bank_name,mode")
      .eq("organization_id", id),
    db.from("members").select("id",{count:"exact",head:true}).eq("organization_id",id),
    db.from("cooperative_branches").select("id",{count:"exact",head:true}).eq("organization_id",id).eq("active",true),
    db.from("organization_admins").select("id",{count:"exact",head:true}).eq("organization_id",id).eq("status","active"),
  ]);
  const policy=await enrolment(id);
  const mode = settings.data?.public_key?.split("_")[1];
  const account = { data: accounts.data?.find(a => a.mode === mode), error: accounts.error };
  const receivingStatus = account.data?.status === "active" ? "active"
    : account.data && setup.data?.status === "needs_review" ? "needs_review"
    : account.data?.status || "not_started";
  if (org.error || settings.error || setup.error || account.error)
    throw Error("Cooperative configuration could not be loaded. Please retry.");
  if (!org.data) notFound();
  const record = org.data as unknown as Record<string,any> & { id:string; name:string; business_description?:string; social_links?:string };
  const active = ["approved","active"].includes(record.status);
  const term = record.subscription_end_date ? new Date(record.subscription_end_date).toLocaleDateString("en-GB", {day:"numeric",month:"short",year:"numeric",timeZone:"Africa/Lagos"}) : "No end date";
  const trigger = "h-10 text-sm data-[state=active]:bg-blue-50 data-[state=active]:text-blue-800 data-[state=active]:shadow-none";
  const panel = "rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
  const summary = [
    ["Plan",record.subscription_plan?.replaceAll("_"," ") || "Unassigned"],
    ["Term ends",term],["Members",members.count ?? "Unavailable"],["Active branches",branches.count ?? "Unavailable"]
  ];
  function fields(keys: string[]) {
    const display = (key:string) => {
      const value = String(record[key] ?? "").trim();
      return key.endsWith("_type") ? value.replaceAll("_"," ") : value;
    };
    return <dl className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
      {keys.map(key=><div key={key} className="min-w-0">
        <dt className="text-xs text-slate-500">{profileLabels[key]}</dt>
        <dd className="mt-1 break-words text-sm font-medium [overflow-wrap:anywhere]">{display(key) || "Not recorded"}</dd>
      </div>)}
    </dl>;
  }
  return (
    <div className="min-h-screen">
      <OwnerNav user={user} />
      <main className="mx-auto min-w-0">
        <div className="mx-auto max-w-6xl space-y-5 pb-24">
          <Link className="inline-flex items-center gap-2 text-sm font-medium text-blue-700 hover:underline" href="/auth/super_admin/organizations">
            <ArrowLeft size={16}/> Cooperatives
          </Link>
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium tracking-wide text-slate-600">{record.cooperative_id}</span>
                <span className={"rounded-full px-2.5 py-1 text-xs font-medium capitalize "+(active?"bg-emerald-50 text-emerald-800":"bg-amber-50 text-amber-900")}>
                  {active?"Active":record.status}
                </span>
              </div>
              <h1 className="text-2xl font-semibold text-slate-950 [overflow-wrap:anywhere] sm:text-3xl">{record.name}</h1>
            </div>
            <Link className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800"
              href={"/auth/super_admin/support?q="+encodeURIComponent(record.cooperative_id)}>
              Account support <ArrowUpRight size={16}/>
            </Link>
          </header>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
            {summary.map(([key,value])=><div className="bg-white px-4 py-4 sm:px-5" key={key}>
              <dt className="text-xs text-slate-500">{key}</dt>
              <dd className="mt-1 text-base font-semibold capitalize text-slate-900">{value}</dd>
            </div>)}
          </dl>
          {owners.count===0&&<p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            No active administrator is linked to this cooperative. Check the registration and account history before making changes.
          </p>}
          <Tabs defaultValue={policy?.request?"payments":"overview"} className="gap-5">
            <TabsList aria-label="Cooperative details" className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl border bg-white p-1 sm:grid-cols-4">
              <TabsTrigger value="overview" className={trigger}><LayoutGrid/>Overview</TabsTrigger>
              <TabsTrigger value="profile" className={trigger}><Files/>Registration</TabsTrigger>
              <TabsTrigger value="portal" className={trigger}><Globe2/>Portal</TabsTrigger>
              <TabsTrigger value="payments" className={trigger}><Landmark/>Payments</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="grid min-w-0 items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
              <section className={panel}>
                <h2 className="mb-5 flex items-center gap-2 text-lg font-semibold"><Building2 className="size-5 text-blue-700"/>Cooperative details</h2>
                {fields(["primary_contact_person","official_phone","official_email","primary_sector","office_city","office_state"])}
              </section>
              <section className={panel+" space-y-4 text-sm"}>
                <h2 className="text-lg font-semibold">Account status</h2>
                <p className="flex justify-between gap-3">Administrators <strong>{owners.count ?? "Unavailable"}</strong></p>
                <p className="flex justify-between gap-3">Subscription <strong className="capitalize">{record.subscription_status || "Unknown"}</strong></p>
                <p className="flex justify-between gap-3">Receiving account <strong className="capitalize">{receivingStatus.replaceAll("_"," ")}</strong></p>
                <p className="border-t pt-4 text-xs leading-5 text-slate-600">Portal and registration changes require an administrative review. Use Account support for member records and recovery.</p>
              </section>
              <BusinessSummary organization={record} />
            </TabsContent>
            <TabsContent value="profile" className="space-y-5">
              <section className={panel}>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">Registered details</h2>
                  <CooperativeProfileEditor organization={record} />
                </div>
                {fields(cooperativeProfileFields.filter(key=>!["business_description","social_links"].includes(key)))}
              </section>
              <CacReview organization={record} />
            </TabsContent>
            <TabsContent value="portal">
              <CooperativePortalEditor id={id} subdomain={record.portal_subdomain} status={record.status} />
            </TabsContent>
            <TabsContent value="payments">
              {policy?.request&&<p className="mb-4 rounded-xl border bg-blue-50 p-4 text-sm">{policy.request==="managed"?"Managed setup requested. Confirm the approved cooperative and its dedicated merchant before enabling live payments.":"Move to own gateway requested. Reconcile outstanding transfers, member accounts and merchant settlements before handover. Do not replace credentials here."}</p>}
              <CooperativePaymentEditor id={id} settings={settings.data?{...settings.data,public_key:""}:null}
                setup={receivingStatus}
                account={account.data?.status==="active"?account.data:null} />
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
}
