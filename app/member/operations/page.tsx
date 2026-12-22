import { getMemberSession } from "@/lib/member-auth";
import { redirect } from "next/navigation";
import { MemberNav } from "@/components/member/member-nav";
import { Operations } from "@/components/operations/workspace";
export const dynamic = "force-dynamic";
export default async function Page() {
  const session = await getMemberSession();
  if (!session || session.requirePasswordChange) redirect("/member/login");
  return (
    <div className="min-h-screen bg-slate-50">
      <MemberNav
        member={{
          full_name: session.fullName,
          member_id: session.memberPublicId,
          status: session.status,
        }}
        organization={{
          name: session.organizationName,
          cooperative_id: session.cooperativeId,
        }}
      />
      <Operations role="member" />
    </div>
  );
}
