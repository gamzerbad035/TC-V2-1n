import { redirect } from "next/navigation";
import Link from "next/link";
import { getStaffSession } from "@/lib/staff-auth";
import { STAFF_ROLES, isStaffRole } from "@/lib/staff-permissions";
import { StaffNav } from "@/components/staff/staff-nav";
import { CooperativeSecuritySettings } from "@/components/cooperative/security-settings";
export const dynamic = "force-dynamic";
export default async function Page() {
  const session = await getStaffSession();
  if (!session) redirect("/staff/login");
  return (
    <div className="min-h-screen bg-[#f6f7f3]">
      <StaffNav
        staffName={session.fullName}
        staffEmail={session.email}
        staffRole={session.role}
        organizationName={session.organizationName}
      />
      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8 lg:ml-64 lg:px-10">
        <header>
          <p className="text-xs uppercase tracking-wider text-teal-700">
            Personal account
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Profile & security</h1>
        </header>
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="text-xl font-semibold">{session.fullName}</h2>
          <p className="mt-2 text-sm text-slate-500">
            {session.email} · {session.organizationName}
          </p>
          <p className="mt-4 text-sm">
            {isStaffRole(session.role)
              ? STAFF_ROLES[session.role].label
              : "Staff"}
          </p>
          <p className="mt-3 text-xs text-slate-500">
            Your cooperative owner manages your name, role and access status.
            Never share your login.
          </p>
          <Link
            href="/auth/reset-password?portal=staff"
            className="mt-5 inline-block text-sm text-teal-800 underline"
          >
            Change my password
          </Link>
        </section>
        <CooperativeSecuritySettings audience="staff" />
      </main>
    </div>
  );
}
