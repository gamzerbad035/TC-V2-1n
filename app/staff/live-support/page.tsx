import { staffCan } from "@/lib/staff-permissions";
import { redirect } from "next/navigation";
import { LiveSupport } from "@/components/support/live-support";
import { getStaffSession } from "@/lib/staff-auth";
import { StaffNav } from "@/components/staff/staff-nav";
export default async function Page() {
  const s = await getStaffSession();
  if (!s) redirect("/staff/login");
  if (!staffCan(s, "support")) redirect("/staff/dashboard");
  return (
    <div className="min-h-screen bg-slate-50">
      <StaffNav
        staffName={s.fullName}
        staffEmail={s.email}
        staffRole={s.role}
        duties={s.duties}
        organizationName={s.organizationName}
      />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 lg:ml-72">
        <header>
          <h1 className="text-3xl font-semibold text-slate-900">
            Live support
          </h1>
          <p className="mt-2 text-slate-500">
            Manage conversations, connect an agent and follow every request
            through to resolution.
          </p>
        </header>
        <LiveSupport portal="staff" inbox={true} />
      </main>
    </div>
  );
}
