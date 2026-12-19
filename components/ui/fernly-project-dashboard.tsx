"use client";
// Adapted from the supplied Fernly project dashboard by Code and Chill.
// Use live CoovantaOS figures, portal-aware links and the real support queue.
import { useState } from "react";
import useSWR from "swr";
import {
  ArrowUpRight,
  Plus,
  UsersRound,
  MessageCircle,
  Inbox,
  ArrowRight,
  ClipboardCheck,
  Clock3,
} from "lucide-react";
import Link from "@/components/shared/navigation-link";
import { call, date } from "@/components/desk/common";
import { ticketRef } from "@/lib/desk/policy";
import type { OverviewOrganization } from "@/components/dashboard/overview";

const root = "/auth/super_admin";
const format = (n: number) => n.toLocaleString("en-NG");
const circle =
  "grid size-8 shrink-0 place-items-center rounded-full border border-slate-300 transition-transform group-hover:rotate-45";
const panel = "fy-panel relative min-w-0 rounded-[20px] bg-white p-4 sm:p-5";
const title = "text-[17px] font-semibold tracking-tight";
type Row = Pick<
  OverviewOrganization,
  "name" | "billing" | "created_at" | "status" | "id" | "cooperative_id"
>;
function StatCard({
  area,
  label,
  value,
  note,
  href,
  hero,
}: {
  area: string;
  label: string;
  value: number;
  note: string;
  href: string;
  hero?: boolean;
}) {
  return (
    <Link
      style={{ gridArea: area }}
      href={root + href}
      className={
        panel +
        " group flex flex-col justify-between gap-3 " +
        (hero ? "fy-hero" : "")
      }
    >
      <div className="flex items-start justify-between gap-1 font-medium text-[13px] sm:text-[15px]">
        {label}
        <span
          className={circle + (hero ? " border-0 bg-white text-[#062363]" : "")}
        >
          <ArrowUpRight size={18} />
        </span>
      </div>
      <strong className="text-3xl font-semibold tracking-tight tabular-nums sm:text-[38px]">
        {format(value)}
      </strong>
      <p className={"text-xs " + (hero ? "text-blue-100" : "text-slate-500")}>
        {note}
      </p>
    </Link>
  );
}
function Registrations({ rows, now }: { rows: Row[]; now: number }) {
  const [monthly, mode] = useState(false);
  const today = new Date(now + 3600000);
  const bins = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setUTCHours(0, 0, 0, 0);
    if (monthly) {
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + i - 6);
    } else d.setUTCDate(d.getUTCDate() + i - 6);
    const start = d.getTime() - 3600000;
    const label = d.toLocaleDateString("en-GB", {
      timeZone: "UTC",
      ...(monthly ? { month: "short" } : { weekday: "short" }),
    });
    const full = d.toLocaleDateString("en-GB", {
      timeZone: "UTC",
      month: "short",
      year: "numeric",
      ...(!monthly ? { day: "numeric" } : {}),
    });
    if (monthly) d.setUTCMonth(d.getUTCMonth() + 1);
    else d.setUTCDate(d.getUTCDate() + 1);
    const count = rows.filter((r) => {
      const x = Date.parse(r.created_at || "");
      return x >= start && x < d.getTime() - 3600000;
    }).length;
    return { count, label, full };
  });
  const peak = Math.max(1, ...bins.map((b) => b.count));
  return (
    <section style={{ gridArea: "an" }} className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={title}>Registrations</h2>
        <select
          value={monthly ? "m" : "d"}
          onChange={(e) => mode(e.target.value === "m")}
          aria-label="Registration period"
          className="rounded-full border px-3 py-1.5 text-xs"
        >
          <option value="d">Last 7 days</option>
          <option value="m">Last 7 months</option>
        </select>
      </div>
      <ol className="mt-5 grid h-40 grid-cols-7 gap-2 sm:gap-3">
        {bins.map(({ count, label, full }, i) => (
          <li
            key={full}
            title={full + " · " + count}
            className="flex flex-col items-center gap-2 text-xs"
          >
            <div className="fy-hatch relative flex w-full max-w-12 flex-1 items-end rounded-full">
              <span
                className={
                  "w-full rounded-full transition-all " +
                  (i === 6 ? "bg-[#00b9f2]" : "bg-[#0055e7]")
                }
                style={{ height: (count / peak) * 100 + "%" }}
              />
              <b
                className={
                  "absolute inset-x-0 bottom-2 text-center text-xs " +
                  (count
                    ? "rounded-full bg-white/95 mx-auto w-fit min-w-5 px-1 py-0.5 text-[#062363]"
                    : "text-slate-700")
                }
              >
                {count}
              </b>
            </div>
            <span className="text-slate-500">{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
function Queue() {
  const { data, error } = useSWR<{
    count: number;
    tickets: {
      id: number;
      subject: string;
      status: string;
      updated_at: string;
    }[];
  }>("/api/super_admin/team?section=tickets&state=open", call, {
    refreshInterval: 30000,
    shouldRetryOnError: false,
  });
  return (
    <section
      style={{ gridArea: "pr" }}
      className={panel + " fy-grow flex flex-col"}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className={title}>Open tickets</h2>
        <Link
          href={root + "/tickets"}
          aria-label="Open all tickets"
          className={circle}
        >
          <ArrowUpRight size={17} />
        </Link>
      </div>
      {error ? (
        <p className="my-4 text-sm">Ticket queue unavailable</p>
      ) : !data ? (
        <p className="my-4 text-sm">Loading tickets…</p>
      ) : data.count ? (
        <ul className="my-2 divide-y">
          {data.tickets.slice(0, 4).map((t) => (
            <li key={t.id}>
              <Link
                href={root + "/tickets?ticket=" + t.id}
                className="block py-3 hover:text-blue-700"
              >
                <span className="text-[11px] font-medium text-blue-700">
                  {ticketRef(t.id)} · {t.status}
                </span>
                <strong className="block truncate text-sm font-medium">
                  {t.subject}
                </strong>
                <span className="text-[11px] text-slate-500">
                  {date(t.updated_at)} WAT
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="my-auto py-6">
          <Inbox size={25} className="mb-3 text-blue-600" />
          <p className="text-sm font-medium">No open tickets</p>
          <p className="mt-1 text-xs text-slate-500">
            New email requests will appear here.
          </p>
        </div>
      )}
      <Link
        href={root + "/tickets"}
        className="mt-auto flex items-center justify-between pt-3 text-sm font-medium text-blue-700"
      >
        View inbox <ArrowRight size={16} />
      </Link>
    </section>
  );
}
export function PlatformOverview({
  organizations: rows,
  members,
  loans,
  error,
  now,
}: {
  organizations: Row[];
  members: number;
  loans: number;
  error: boolean;
  now: number;
}) {
  const pending = rows.filter((x) => x.billing === "Background check").length;
  const active = rows.filter((x) =>
    ["active", "approved"].includes(x.status),
  ).length;
  const paid = rows.filter((x) => x.billing === "Active").length;
  const trials = rows.filter((x) => x.billing === "Trial").length;
  const pct = rows.length ? Math.round((100 * paid) / rows.length) : 0;
  const split = rows.length ? (180 * (paid + trials)) / rows.length : 0;
  return (
    <main className="fy-root mx-auto">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-[36px]">Dashboard</h1>
          <p className="mt-2 text-sm text-slate-500">
            Cooperative activity and customer support
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={root + "/create-cooperative"} className="fy-primary">
            <Plus size={18} />
            Add cooperative
          </Link>
          <Link href={root + "/team"} className="fy-primary fy-ghost">
            <UsersRound size={17} />
            Support team
          </Link>
        </div>
      </header>
      {error && (
        <p role="alert" className="mb-5 text-sm text-red-700">
          Some totals are unavailable. Refresh to try again.
        </p>
      )}
      <div className="fy-grid">
        <StatCard
          area="s1"
          label="Cooperatives"
          value={rows.length}
          note={format(active) + " active or approved"}
          href="/organizations"
          hero
        />
        <StatCard
          area="s2"
          label="Members"
          value={members}
          note="Across all cooperatives"
          href="/reports"
        />
        <StatCard
          area="s3"
          label="Loans"
          value={loans}
          note="Total applications"
          href="/reports"
        />
        <StatCard
          area="s4"
          label="Pending checks"
          value={pending}
          note="Background checks"
          href="/approvals"
        />
        <Registrations rows={rows} now={now} />
        <section
          style={{ gridArea: "re" }}
          className={panel + " flex flex-col"}
        >
          <h2 className={title}>Review queue</h2>
          <span className="mt-5 grid size-10 place-items-center rounded-full bg-[#eaf6ff] text-blue-700">
            {pending ? <Clock3 /> : <ClipboardCheck />}
          </span>
          <p className="my-4 text-[19px] font-semibold leading-tight tracking-tight">
            {pending
              ? format(pending) +
                " registration" +
                (pending === 1 ? "" : "s") +
                " to review"
              : "All checks complete"}
          </p>
          <Link className="fy-primary mt-auto" href={root + "/approvals"}>
            View checks <ArrowRight size={15} />
          </Link>
        </section>
        <div className="fy-side">
          <Queue />
          <section
            style={{ gridArea: "tr" }}
            className={panel + " fy-swirl flex min-h-44 flex-col"}
          >
            <h2 className={title}>Conversations</h2>
            <Link
              href={root + "/whatsapp"}
              className="mt-auto flex items-center gap-2 pt-6 text-sm"
            >
              <MessageCircle size={17} />
              WhatsApp <ArrowUpRight className="ml-auto" size={16} />
            </Link>
            <Link
              href={root + "/live-support"}
              className="mt-3 flex items-center gap-2 border-t border-white/20 pt-3 text-sm"
            >
              <Inbox size={17} />
              Live support <ArrowUpRight className="ml-auto" size={16} />
            </Link>
          </section>
        </div>
        <section style={{ gridArea: "tm" }} className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={title}>Latest cooperatives</h2>
            <Link
              href={root + "/organizations"}
              className="text-xs font-medium text-blue-700"
            >
              View all
            </Link>
          </div>
          <ul className="mt-3 divide-y">
            {rows.slice(0, 4).map((o) => (
              <li key={o.id}>
                <Link
                  href={root + "/organizations"}
                  className="flex items-center gap-3 py-2.5"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700">
                    {o.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm font-medium">
                      {o.name}
                    </strong>
                    <span className="text-xs text-slate-500">
                      {o.cooperative_id}
                    </span>
                  </span>
                  <span
                    className={
                      "max-w-[42%] rounded-xl px-2 py-1 text-xs " +
                      (o.billing === "Active"
                        ? "bg-emerald-50 text-emerald-800"
                        : o.billing === "Trial"
                          ? "bg-blue-50 text-blue-800"
                          : "bg-amber-50 text-amber-800")
                    }
                  >
                    {o.billing}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {!rows.length && (
            <p className="mt-8 text-sm text-slate-500">No registrations yet.</p>
          )}
        </section>
        <section
          style={{ gridArea: "pg" }}
          className={panel + " flex flex-col"}
        >
          <div className="flex items-center justify-between gap-1">
            <h2 className={title}>Subscriptions</h2>
            <Link
              className={circle}
              href={root + "/subscriptions"}
              aria-label="Manage subscriptions"
            >
              <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="relative mx-auto my-auto aspect-[2/1] w-full max-w-[235px] overflow-hidden">
            <div
              className="absolute inset-x-0 top-0 aspect-square rounded-full"
              style={{
                background:
                  "conic-gradient(from -90deg,#0055E7 0 " +
                  (rows.length ? (180 * paid) / rows.length : 0) +
                  "deg,#00B9F2 0 " +
                  split +
                  "deg,#e4edf9 0)",
                maskImage: "radial-gradient(circle,transparent 48%,black 49%)",
              }}
            />
            <div className="absolute inset-x-0 bottom-0 text-center">
              <strong className="text-3xl font-semibold tracking-tight">
                {pct}%
              </strong>
              <p className="text-xs text-slate-500">Active</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-3 text-xs">
            {[
              ["Active", paid, "#0055E7"],
              ["Trial", trials, "#00B9F2"],
              ["Other", rows.length - paid - trials, "#dae4f4"],
            ].map(([label, n, color]) => (
              <span key={label} className="flex items-center gap-1">
                <i
                  className="size-2 rounded-full"
                  style={{ background: String(color) }}
                />
                {label} {n}
              </span>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
