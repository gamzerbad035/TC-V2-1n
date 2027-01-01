import {NewMemberForm} from "./new-member-form"
import {enrolment,blocked} from "@/lib/enrolment"
import { redirect } from "next/navigation";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "./cooperative-nav";
import { RegistrationLinkDisplay } from "./registration-link-display";
import { Identity } from "@/components/loans/identity";
import { depositRequest } from "@/lib/deposit-request";
import Link from "@/components/shared/navigation-link";

const areas = {
  "identity-reviews": [
    "Identity reviews (KYC)",
    "Review identity evidence for loans, guarantees and personal deposit numbers. Check completed decisions on each member’s profile.",
  ],
  invitations: [
    "Invite members",
    "Share the registration link only with people joining your cooperative. After they apply, open Membership approvals.",
  ],
  "membership-approvals": [
    "Membership approvals",
    "Open a member’s full application to compare their information and photos. Approval records manual verification and activates membership.",
  ],
  "deposit-requests": [
    "Deposit requests",
    "Check unresolved requests against the connected Paystack dashboard before advising a member to retry. Never ask for a password, PIN or ID in chat.",
  ],
};
export async function MembershipDesk({
  area,
  page = 1,
  issued = false,
}: {
  area: keyof typeof areas;
  page?: number;
  issued?: boolean;
}) {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/cooperative/members");
  const db = createAdminClient(),
    org = actor.organizationId;
  const start = (page - 1) * 25;
  const base = "/auth/cooperative/" + area;
  const url = (n: number) =>
    base + "?page=" + n + (issued ? "&view=issued" : "");
  const style = "rounded-xl border bg-white p-5";
  const action = "font-medium text-blue-700 hover:underline";
  async function content() {
    if (area === "identity-reviews") return <Identity owner />;
    if (area === "invitations") {
      if(!(await enrolment(org))?.ready)return <div className={style}>{blocked} <Link className={action} href="/auth/cooperative/settings?tab=payment">Open payment setup →</Link></div>
      const { data, error } = await db
        .from("organizations")
        .select("name,cooperative_id,member_registration_id")
        .eq("id", org)
        .single();
      return (
        <div className={style}>
          {error || !data?.member_registration_id ? (
            <p role="alert">
              Registration link unavailable. Contact Account support.
            </p>
          ) : (
            <RegistrationLinkDisplay
              memberRegistrationId={data.member_registration_id}
              cooperativeName={data.name}
              cooperativeId={data.cooperative_id}
            />
          )}
          {data?.member_registration_id&&<NewMemberForm org={org}/>}
          <div className="mt-5 flex flex-wrap gap-5">
            <Link
              className={action}
              href="/auth/cooperative/membership-approvals"
            >
              Review applications →
            </Link>
            <Link className={action} href="/auth/cooperative/members/import">
              Import existing records →
            </Link>
          </div>
        </div>
      );
    }
    const deposits = area === "deposit-requests";
    const query = db
      .from("member_deposit_accounts")
      .select(
        "id,member_id,consent_at,request_stage,result_at,lease_until,members!inner(member_id,full_name,organization_id)",
      )
      .eq("organization_id", org)
      .eq("members.organization_id", org);
    const result = deposits
      ? await (
          issued
            ? query.not("account_number", "is", null)
            : query.is("account_number", null)
        )
          .order("consent_at", { ascending: false })
          .order("id")
          .range(start, start + 25)
      : await db
          .from("members")
          .select("id,member_id,full_name,created_at")
          .eq("organization_id", org)
          .eq("status", "pending")
          .order("created_at")
          .order("id")
          .range(start, start + 25);
    return (
      <>
        {deposits && (
          <div className="flex flex-wrap gap-4 text-sm">
            <Link href={base} className={issued ? action : "font-bold"}>
              Unresolved
            </Link>
            <Link
              href={base + "?view=issued"}
              className={!issued ? action : "font-bold"}
            >
              Issued
            </Link>
            <Link
              href="/auth/cooperative/settings?tab=payment"
              className={action}
            >
              Payment settings →
            </Link>
          </div>
        )}
        {result.error ? (
          <div role="alert" className={style}>
            Requests could not be loaded.{" "}
            <Link className={action} href={url(page)}>
              Retry
            </Link>
          </div>
        ) : !result.data?.length ? (
          <div className={style}>
            No{" "}
            {deposits
              ? issued
                ? "issued numbers"
                : "unresolved deposit requests"
              : "pending applications"}{" "}
            on this page.
          </div>
        ) : (
          result.data.slice(0, 25).map((row: any) => {
            const m = deposits ? row.members : row,
              progress = deposits ? depositRequest(row, issued) : null;
            return (
              <article key={row.id} className={style}>
                <div className="flex flex-wrap justify-between gap-3">
                  <Link
                    className={action}
                    href={
                      "/auth/cooperative/members/" +
                      (deposits ? row.member_id : m.id) +
                      "/profile"
                    }
                  >
                    {m.full_name} · {m.member_id} →
                  </Link>
                  <span className="text-sm font-semibold">
                    {progress?.state || "Pending review"}
                  </span>
                </div>
                <p className="my-1 text-xs text-slate-500">
                  {new Date(progress?.at || row.created_at).toLocaleString(
                    "en-NG",
                    { timeZone: "Africa/Lagos" },
                  )}{" "}
                  WAT
                </p>
                {progress && (
                  <p className="text-sm leading-6">{progress.message}</p>
                )}
              </article>
            );
          })
        )}
        <div className="flex gap-4">
          {page > 1 && (
            <Link className={action} href={url(page - 1)}>
              Previous
            </Link>
          )}
          {(result.data?.length || 0) > 25 && (
            <Link className={action} href={url(page + 1)}>
              Next
            </Link>
          )}
        </div>
      </>
    );
  }
  return (
    <div className="min-h-screen bg-slate-50">
      <CooperativeNav
        organization={actor.organization}
        user={{ id: actor.userId, email: actor.email }}
      />
      <main className="mx-auto max-w-6xl space-y-5 p-4 text-slate-700 md:p-8">
        <Link className={action} href="/auth/cooperative/members">
          ← Members
        </Link>
        <h1 className="text-3xl font-semibold text-[#062363]">
          {areas[area][0]}
        </h1>
        <p>{areas[area][1]}</p>
        {await content()}
      </main>
    </div>
  );
}
