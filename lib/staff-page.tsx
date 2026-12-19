import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/staff-auth";
import { staffCan } from "@/lib/staff-permissions";
import { StaffNav } from "@/components/staff/staff-nav";
import { StaffWorkspace } from "@/components/staff/staff-workspace";
import type { StaffSection } from "@/lib/staff-workspace";
export async function staffPage(section: StaffSection) {
  const session = await getStaffSession();
  if (!session) redirect("/staff/login");
  return (
    <div className="min-h-screen bg-[#f6f7f3]">
      <StaffNav
        staffName={session.fullName}
        staffEmail={session.email}
        staffRole={session.role}
        duties={session.duties}
        organizationName={session.organizationName}
      />
      {staffCan(session, section) ? (
        <StaffWorkspace
          section={section}
          role={session.role}
          duties={session.duties}
          name={session.fullName}
          organizationName={session.organizationName}
        />
      ) : (
        <main className="mx-auto max-w-xl p-8 lg:ml-72">
          <h1 className="text-2xl font-semibold">Access restricted</h1>
          <p className="mt-3 text-slate-600">
            Your assigned role does not include this workspace. Ask your
            cooperative owner if your responsibilities have changed.
          </p>
          <a className="mt-5 inline-block underline" href="/staff/dashboard">
            Return to overview
          </a>
        </main>
      )}
    </div>
  );
}
