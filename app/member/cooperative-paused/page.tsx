import { redirect } from "next/navigation";
import Link from "next/link";
import { getMemberSession } from "@/lib/member-auth";
import { MemberNav } from "@/components/member/member-nav";
import { Button } from "@/components/ui/button";
export const dynamic = "force-dynamic";
export default async function Page() {
  const session = await getMemberSession();
  if (!session) redirect("/member/login");
  return (
    <div className="min-h-screen bg-slate-50">
      <MemberNav
        member={{
          full_name: session.fullName,
          member_id: session.memberPublicId,
        }}
        organization={{ name: session.organizationName }}
      />
      <main className="mx-auto max-w-xl px-4 py-16">
        <section className="rounded-2xl border bg-white p-6 shadow-sm sm:p-9">
          <p className="text-sm font-medium text-primary">
            {session.organizationName}
          </p>
          <h1 className="mt-3 text-2xl font-semibold">
            Your cooperative needs to renew its subscription
          </h1>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            Please contact your cooperative administrator to restore access.
            Your existing account and records remain saved.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/member/dashboard">Check access again</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/member/profile">My account</Link>
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
