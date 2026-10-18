import { redirect } from "next/navigation";
import { platformActor } from "@/lib/console/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PageHeading } from "@/components/console/page-heading";
import {
  PlatformReport,
  type PlatformReportData,
} from "@/components/console/platform-report";
export const dynamic = "force-dynamic";
export default async function Page() {
  if (!(await platformActor())) redirect("/auth/super_admin/login");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/super_admin/login");
  const { data, error } = await createAdminClient().rpc(
    "console_platform_report",
  );
  return (
    <div className="min-h-screen">
      <OwnerNav user={user} />
      <main className="mx-auto">
        <PageHeading
          eyebrow="Network intelligence"
          title="Reports & insights"
          description="A complete view of your cooperative network, subscriptions and recorded financial activity."
        />
        {error || !data ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"
          >
            Reporting data is unavailable. Refresh the page to try again.
          </p>
        ) : (
          <PlatformReport data={data as PlatformReportData} />
        )}
      </main>
    </div>
  );
}
