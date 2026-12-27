import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  PencilLine,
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
async function RecentLoans({ org, id }: { org: string; id: string }) {
  const { data, error } = await createAdminClient()
    .from("loans")
    .select("id,created_at,loan_amount,status")
    .eq("organization_id", org)
    .eq("member_id", id)
    .order("created_at", { ascending: false })
    .limit(5);
  return (
    <section className={panel}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-[#062363]">
          Recent loan applications
        </h2>
        <Link
          className="text-sm font-medium text-blue-700"
          href="/auth/cooperative/loans"
        >
          Loan management
        </Link>
      </div>
      {error || !data ? (
        <p role="status" className="text-sm text-slate-600">
          Loan history is unavailable. Refresh to try again.
        </p>
      ) : !data.length ? (
        <p className="text-sm text-slate-600">No loan applications recorded.</p>
      ) : (
        <ul className="divide-y">
          {data.map((loan) => (
            <li
              key={loan.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <span className="text-slate-600">
                {memberDate(loan.created_at)}
              </span>
              <span className="font-medium tabular-nums">
                {loan.loan_amount != null
                  ? money(Number(loan.loan_amount))
                  : "Unavailable"}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs capitalize">
                {loan.status?.replaceAll("_", " ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
export default async function MemberProfile({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");
  const { id } = await params;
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
  return (
    <div className="min-h-screen">
      <CooperativeNav
        user={{ id: actor.userId, email: actor.email }}
        organization={actor.organization}
      />
      <main className="mx-auto space-y-5">
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-blue-700"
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
          {canEdit && (
            <Link
              className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-medium text-blue-800"
              href={`/auth/cooperative/members/${id}`}
            >
              <PencilLine size={15} />
              Edit profile
            </Link>
          )}
        </header>
        <MemberActions
          key={id + status}
          member={{ id, full_name: name, email: m.email || "" }}
          status={status}
          organizationId={org}
        />
        {canEdit && (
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
        {canEdit && (
          <Suspense
            fallback={
              <p role="status" className={panel}>
                Loading loan history…
              </p>
            }
          >
            <RecentLoans org={org} id={id} />
          </Suspense>
        )}
      </main>
    </div>
  );
}
