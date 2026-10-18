import { redirect } from "next/navigation";
import { platformActor } from "@/lib/console/server";
import { createClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PageHeading } from "@/components/console/page-heading";
import { PlatformSettings } from "@/components/console/platform-settings";
import { SuperAdminManagement } from "@/components/owner/super-admin-management";
export const dynamic = "force-dynamic";
export default async function Page() {
  const actor = await platformActor();
  if (!actor) redirect("/auth/super_admin/login");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/super_admin/login");
  return (
    <div className="min-h-screen">
      <OwnerNav user={user} />
      <main className="mx-auto">
        <PageHeading
          eyebrow="Platform administration"
          title="Platform settings"
          description="Manage communication availability, service notices and your platform’s support identity."
        />
        <PlatformSettings />
        <section className="mt-10">
          <h2 className="mb-4 text-xl font-semibold">Administrator access</h2>
          <SuperAdminManagement currentUserId={actor.userId} />
        </section>
      </main>
    </div>
  );
}
