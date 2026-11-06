import { redirect } from "next/navigation";
import { LiveSupport } from "@/components/support/live-support";
import { MemberNav } from "@/components/member/member-nav";
import { getMemberSession } from "@/lib/member-auth";
export default async function Page() {
  const s = await getMemberSession(true);
  if (!s) redirect("/member/login");
  if (s.requirePasswordChange) redirect("/member/change-password");
  return (
    <div className="min-h-screen bg-slate-50">
      <MemberNav
        member={{ full_name: s.fullName }}
        organization={{ name: s.organizationName }}
      />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 ">
        <header>
          <h1 className="text-3xl font-semibold text-slate-900">
            Cooperative support
          </h1>
          <p className="mt-2 text-slate-500">
            Get help from your cooperative and return to your conversation at
            any time.
          </p>
        </header>
        <LiveSupport portal="member" inbox={false} />
      </main>
    </div>
  );
}
