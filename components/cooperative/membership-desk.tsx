import { NewMemberForm } from "./new-member-form";
import { enrolment, blocked } from "@/lib/enrolment";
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
    "Virtual account requests",
    "Approved members generate personal account numbers in Wallet. Check the connected Paystack dashboard for requests that need attention.",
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
  const action =
    "inline-flex min-h-10 items-center justify-center rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50";
  const active =
    "inline-flex min-h-10 items-center rounded-xl bg-blue-700 px-4 py-2 text-sm font-medium text-white";
  async function content() {
    if (area === "identity-reviews") return <Identity owner />;
    if (area === "invitations") {
      if (!(await enrolment(org))?.ready)
        return (
          <div className={style}>
            {blocked}{" "}
            <Link
              className={action}
              href="/auth/cooperative/settings?tab=payment"
            >
              Open payment setup →
            </Link>
          </div>
        );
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
          {data?.member_registration_id && <NewMemberForm org={org} />}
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
        "id,member_id,customer_code,deposit_email,consent_at,request_stage,result_at,lease_until,members!inner(member_id,full_name,organization_id)",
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
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link
              href={base}
              aria-current={!issued ? "page" : undefined}
              className={issued ? action : active}
            >
              Unresolved
            </Link>
            <Link
              href={base + "?view=issued"}
              aria-current={issued ? "page" : undefined}
              className={!issued ? action : active}
            >
              Issued
            </Link>
            <Link
              href="/auth/cooperative/settings?tab=payment"
              className={action}
            >
              Payment settings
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
                  <div>
                    <h2 className="font-semibold text-blue-950">
                      {m.full_name}
                    </h2>
                    <p className="text-xs text-slate-600">{m.member_id}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={
                        "rounded-full px-3 py-1 text-xs font-semibold " +
                        (issued
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-amber-50 text-amber-900")
                      }
                    >
                      {progress?.state || "Pending review"}
                    </span>
                    <Link
                      className={action}
                      href={
                        "/auth/cooperative/members/" +
                        (deposits ? row.member_id : m.id) +
                        "/profile"
                      }
                    >
                      {deposits ? "View member" : "Review application"}
                    </Link>
                  </div>
                </div>
                <p className="my-1 text-xs text-slate-500">
                  {new Date(progress?.at || row.created_at).toLocaleString(
                    "en-NG",
                    { timeZone: "Africa/Lagos" },
                  )}{" "}
                  WAT
                </p>
                {progress && (
                  <p className="text-sm leading-6">
                    {issued || progress.state === "Processing"
                      ? progress.message
                      : row.request_stage === "validation"
                        ? "Paystack needs bank validation. Ask the member to follow the instructions in Wallet. Check the result in Paystack before advising a retry. Never collect a BVN by message."
                        : row.request_stage === "ownership" &&
                            !row.customer_code
                          ? "Customer details could not be matched. Ask the member to verify a different deposit email in Wallet. Never reassign an existing account."
                          : row.deposit_email && !row.request_stage
                            ? "Deposit email verified. The member can select Generate Account Number in Wallet."
                            : progress.message
                                .replace(
                                  "Ask the cooperative to confirm",
                                  "Confirm",
                                )
                                .replace(
                                  "Ask the cooperative to check",
                                  "Check",
                                )}
                  </p>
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
