import {
  LoanCards,
  RecordList,
  RecordPager,
  recordTabs,
  size,
  type RecordTab,
} from "@/components/org/member-records";
import {memberIdentityState} from "@/lib/member-identity-state";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  UserRound,
  ContactRound,
  Landmark,
  Wallet,
  PiggyBank,
  CreditCard,
} from "lucide-react";
import { cooperativeActor } from "@/lib/console/server";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { memberWalletSnapshot } from "@/lib/cooperative-wallet-snapshot";

import { money, kobo } from "@/lib/reporting/records";
import {
  initials,
  memberDate,
  memberName,
  membership,
} from "@/lib/member-directory";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import Link from "@/components/shared/navigation-link";
import { MemberStatus } from "@/components/org/member-status";
import { MemberActions } from "@/components/org/member-actions";

export const dynamic = "force-dynamic";
const panel = "min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
function Details({
  title,
  rows,
  icon: Icon,
}: {
  title: string;
  rows: [string, string | null | undefined][];
  icon: typeof UserRound;
}) {
  return (
    <section className={panel}>
      <h2 className="mb-5 flex items-center gap-2 font-semibold text-[#062363]">
        <Icon size={18} className="text-blue-600" />
        {title}
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        {rows.map(([key, value]) => (
          <div className="min-w-0" key={key}>
            <dt className="text-xs text-slate-500">{key}</dt>
            <dd className="mt-1 text-sm font-medium [overflow-wrap:anywhere]">
              {value || "Not recorded"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
async function Savings({ org, id }: { org: string; id: string }) {
  try {
    const [{ wallet, mode }, { data, error }] = await Promise.all([
      memberWalletSnapshot(org, id),
      createAdminClient().rpc("member_dashboard_totals", {
        p_org: org,
        p_member: id,
      }),
    ]);
    if (error || !data) throw Error("Totals unavailable");
    const values = [
      { title: "Wallet balance", icon: Wallet, value: money(wallet.balance) },
      {
        title: "Personal savings",
        icon: PiggyBank,
        value: money(kobo(data.personal_savings) / 100),
      },
      {
        title: "Programme savings",
        icon: Landmark,
        value: money(kobo(data.programme_savings) / 100),
      },
      {
        title: "Outstanding loans",
        icon: CreditCard,
        value: money(kobo(data.outstanding_loans) / 100),
      },
    ];
    return (
      <section aria-label="Financial summary">
        {mode === "test" && (
          <p className="mb-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            Test mode · Wallet and savings amounts are simulated.
          </p>
        )}
        <dl className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
          {values.map(({ title, icon: Icon, value }) => (
            <div className={panel + " max-sm:p-3"} key={title}>
              <dt className="flex items-center gap-2 text-xs text-slate-600">
                <Icon size={16} className="hidden sm:block text-blue-600" />
                {title}
              </dt>
              <dd className="mt-2 [overflow-wrap:anywhere] text-sm sm:text-lg font-semibold tabular-nums text-[#062363]">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    );
  } catch {
    return (
      <p role="status" className={panel}>
        Financial summary unavailable. Refresh to try again.
      </p>
    );
  }
}
type Query = { records?: string; page?: string };
async function History({
  org,
  id,
  query,
}: {
  org: string;
  id: string;
  query: Query;
}) {
  const tab: RecordTab =
    query.records && Object.hasOwn(recordTabs, query.records)
      ? (query.records as RecordTab)
      : "loans";
  const page = Math.max(
    0,
    Math.min(100000, (parseInt(query.page || "1") || 1) - 1),
  );
  const link = (section: string, n = 0) =>
    `/auth/cooperative/members/${id}/profile?records=${section}&page=${n + 1}#records`;
  const href = (n: number) => link(tab, n);
  const loans =
    tab === "loans"
      ? await createAdminClient()
          .from("loans")
          .select(
            "id,loan_type_id,created_at,loan_amount,interest_rate,duration_months,total_amount,amount_paid,balance,status,application_date,purpose,approval_date,disbursement_date,rejection_reason",
          )
          .eq("organization_id", org)
          .eq("member_id", id)
          .order("created_at", { ascending: false })
          .order("id")
          .range(page * size, page * size + size)
      : null;
  return (
    <section id="records" className={panel + " scroll-mt-24"}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-[#062363]">Member records</h2>
        {tab === "loans" && (
          <Link
            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50"
            href="/auth/cooperative/loans"
          >
            Loan management
          </Link>
        )}
      </header>
      <nav aria-label="Member records" className="mb-4 flex flex-wrap gap-2">
        {Object.entries(recordTabs).map(([key, name]) => (
          <Link
            key={key}
            aria-current={key === tab ? "page" : undefined}
            prefetch={false}
            href={link(key)}
            className={`rounded-full px-3 py-2 text-xs font-medium ${key === tab ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700 hover:bg-blue-50"}`}
          >
            {name}
          </Link>
        ))}
      </nav>
      {tab === "loans" ? (
        loans?.error || !loans?.data ? (
          <p role="alert">Loan records unavailable. Refresh to try again.</p>
        ) : (
          <>
            <LoanCards loans={loans.data.slice(0, size)} org={org} id={id} />
            <RecordPager
              page={page}
              more={loans.data.length > size}
              href={href}
            />
          </>
        )
      ) : (
        <RecordList org={org} id={id} tab={tab} page={page} href={href} />
      )}
    </section>
  );
}
export default async function MemberProfile({
  params,
  searchParams,
}: {
  searchParams: Promise<Query>;
  params: Promise<{ id: string }>;
}) {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");
  const { id } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const org = actor.organizationId;
  const [{ data: m, error }, owner] = await Promise.all([
    createAdminClient()
      .from("members")
      .select(
        "id,member_id,full_name,first_name,last_name,phone,email,occupation,address,employer,date_of_birth,status,created_at,approved_at",
      )
      .eq("id", id)
      .eq("organization_id", org)
      .maybeSingle(),
    staffOwner(),
  ]);
  if (error) throw Error("Member profile could not be loaded. Retry shortly.");
  if (!m) notFound();
  const name = memberName(m),
    status = membership(m);
  const canEdit = owner?.organizationId === org;
  const identity=canEdit ? await memberIdentityState(createAdminClient(),org,id).catch(()=>null) : null;
  const verdict= !identity ? "Could not refresh identity. Reload to retry." :
    identity.state==="verified" ? "Identity verified until "+memberDate(identity.expires) :
    identity.needsPhotos ? "Waiting for member photos" :
    identity.state==="pending" ? "Awaiting identity review" :
    identity.state==="new" ? "Identity check not started" : "New identity check required";
  return (
    <div className="min-h-screen">
      <CooperativeNav
        user={{ id: actor.userId, email: actor.email }}
        organization={actor.organization}
      />
      <main className="mx-auto space-y-5">
        <Link
          className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50"
          href="/auth/cooperative/members"
        >
          <ArrowLeft size={16} />
          All members
        </Link>
        <header className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-[#062363] p-5 text-white sm:p-7">
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden
              className="grid size-14 shrink-0 place-items-center rounded-full bg-white/15 text-xl font-semibold"
            >
              {initials(m)}
            </span>
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-blue-100">
                <span className="break-all">{m.member_id || "ID pending"}</span>
                <MemberStatus status={status} />
              </div>
              <h1 className="break-words text-2xl font-semibold text-white!">
                {name}
              </h1>
              <p className="mt-1 text-xs text-blue-100">
                Registered {memberDate(m.created_at)}
              </p>
            </div>
          </div>
          {canEdit && status!=="pending" && (
            <Link className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium underline" href="/auth/cooperative/identity-reviews">{verdict} · Identity reviews</Link>
          )}
        </header>
        {canEdit && <MemberActions
          key={id + status}
          member={{ id, full_name: name, email: m.email || "" }}
          status={status}
          organizationId={org}
        />}
        {canEdit && status!=="pending" && (
          <Suspense
            fallback={
              <p role="status" className={panel}>
                Loading wallet and savings…
              </p>
            }
          >
            <Savings id={id} org={org} />
          </Suspense>
        )}
        {canEdit && status!=="pending" && (
          <Suspense
            fallback={
              <p role="status" className={panel}>
                Loading member records…
              </p>
            }
          >
            <History org={org} id={id} query={query} />
          </Suspense>
        )}
        <div className="grid gap-4 xl:grid-cols-2">
          <Details
            title="Contact & employment"
            icon={ContactRound}
            rows={[
              ["Email", m.email],
              ["Phone", m.phone],
              ["Address", m.address],
              ["Occupation", m.occupation],
              ...(canEdit
                ? ([
                    ["Employer", m.employer],
                    [
                      "Date of birth",
                      m.date_of_birth ? memberDate(m.date_of_birth) : null,
                    ],
                  ] as [string, string | null][])
                : []),
            ]}
          />
          <Details
            title="Membership"
            icon={UserRound}
            rows={[
              ["Member ID", m.member_id],
              ["Status", status[0].toUpperCase() + status.slice(1)],
              ["Registered", memberDate(m.created_at)],
              ["Approved", m.approved_at ? memberDate(m.approved_at) : null],
            ]}
          />
        </div>
      </main>
    </div>
  );
}
