import { redirect } from "next/navigation";
import { platformActor } from "@/lib/console/server";
import { createClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PageHeading } from "@/components/console/page-heading";
import { Communications } from "@/components/console/communications";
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
          title="Communications centre"
          description="Keep cooperatives informed with service notices, maintenance updates and accountable email delivery."
        />
        <Communications scope="platform" />
      </main>
    </div>
  );
}
