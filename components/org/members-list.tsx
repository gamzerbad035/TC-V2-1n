"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Search, Users, X } from "lucide-react";
import Link from "@/components/shared/navigation-link";
import { MemberStatistics } from "@/components/cooperative/member-statistics";
import {
  directoryCounts,
  directoryResults,
  initials,
  memberDate,
  memberName,
  membership,
  type DirectoryMember,
} from "@/lib/member-directory";
import { MemberStatus } from "./member-status";

const perPage = 15;
const grid =
  "md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_7rem_7.5rem] xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_7rem_7rem_8rem] md:items-center md:gap-3";
const control =
  "min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-blue-600";

export function MembersList({
  members,
  limit,
}: {
  members: DirectoryMember[];
  limit: number | null | undefined;
}) {
  const [query, search] = useState(""),
    [status, filter] = useState("all"),
    [order, sort] = useState("newest"),
    [index, go] = useState(0);
  const counts = useMemo(() => directoryCounts(members), [members]);
  const results = useMemo(
    () => directoryResults(members, query, status, order),
    [members, query, status, order],
  );
  function choose(s: string) {
    filter(s);
    go(0);
  }
  const page = Math.min(
    index,
    Math.max(0, Math.ceil(results.length / perPage) - 1),
  );
  const start = page * perPage;
  return (
    <>
      <MemberStatistics
        total={members.length}
        counts={counts}
        limit={limit}
        selected={status}
        onSelect={choose}
      />
      <section
        aria-label="Member directory"
        className="mt-4 sm:mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="grid grid-cols-2 gap-2 p-3 sm:p-4 md:grid-cols-[1fr_auto_auto]">
          <div className="relative col-span-2 md:col-span-1">
            <Search
              aria-hidden
              className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-500"
            />
            <input
              aria-label="Search by name, ID, email or phone"
              className={control + " w-full pl-10! pr-9!"}
              placeholder="Name, ID, email or phone"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                go(0);
              }}
            />
            {query && (
              <button
                aria-label="Clear search"
                className="absolute inset-y-0 right-0 px-3"
                onClick={() => {
                  search("");
                  go(0);
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <select
            aria-label="Membership status"
            className={control + " max-sm:px-1.5!"}
            value={status}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="all">All statuses</option>
            {Array.from(counts, ([s, n]) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1).replaceAll("_", " ")} ({n})
              </option>
            ))}
          </select>
          <select
            aria-label="Sort members"
            className={control + " max-sm:px-1.5!"}
            value={order}
            onChange={(e) => {
              sort(e.target.value);
              go(0);
            }}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        <div
          className={
            grid +
            " hidden border-y bg-slate-50 px-5 py-3 text-xs font-medium text-slate-600"
          }
          aria-hidden
        >
          <span>Member</span>
          <span>Contact</span>
          <span>Status</span>
          <span className="hidden xl:block">Registered</span>
          <span />
        </div>
        <ul className="divide-y divide-slate-100">
          {results.slice(start, start + perPage).map((m) => {
            const name = memberName(m),
              state = membership(m);
            return (
              <li key={m.id}>
                <Link
                  href={`/auth/cooperative/members/${m.id}/profile`}
                  prefetch={false}
                  className={
                    grid +
                    " group flex flex-col gap-3 px-4 py-4 text-sm hover:bg-blue-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 md:px-5"
                  }
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-800"
                    >
                      {initials(m)}
                    </span>
                    <span className="min-w-0">
                      <span className="block break-words font-semibold text-[#062363] group-hover:text-blue-700">
                        {name}
                      </span>
                      <span className="mt-1 block break-all text-xs text-slate-500">
                        {m.member_id || "ID pending"}
                      </span>
                    </span>
                  </span>
                  <span className="min-w-0 text-xs leading-5 text-slate-600">
                    <span className="block break-all">
                      {m.email || "No email recorded"}
                    </span>
                    {m.phone && (
                      <span className="block break-words">{m.phone}</span>
                    )}
                    <span className="block text-slate-500 xl:hidden">
                      Registered {memberDate(m.created_at)}
                    </span>
                  </span>
                  <div className="flex items-center justify-between gap-2 md:contents">
                    <MemberStatus status={state} />
                    <span className="hidden text-xs text-slate-600 xl:block">
                      {memberDate(m.created_at)}
                    </span>
                    <span className="inline-flex items-center justify-end gap-1 text-[13px] font-medium text-blue-700 group-hover:underline">
                      {state === "pending" ? "Review" : "View profile"}{" "}
                      <ChevronRight size={16} />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        {!results.length && (
          <div className="p-10 text-center">
            <Users className="mx-auto mb-3 text-slate-400" />
            <p className="font-semibold">
              {members.length ? "No matching members" : "No members yet"}
            </p>
            {members.length ? (
              <button
                className="mt-2 text-sm font-medium text-blue-700"
                onClick={() => {
                  search("");
                  choose("all");
                }}
              >
                Clear filters
              </button>
            ) : (
              <p className="mt-2 text-sm text-slate-600">
                Add a member to start your directory.
              </p>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-slate-600">
          <span role="status">
            {results.length
              ? start +
                1 +
                "–" +
                Math.min(start + perPage, results.length) +
                " of "
              : ""}
            {results.length} {results.length === 1 ? "member" : "members"}
          </span>
          {results.length > perPage && (
            <div className="flex gap-2">
              <button
                disabled={!page}
                className="rounded-lg border px-3 py-2 disabled:opacity-50"
                onClick={() => go(page - 1)}
              >
                Previous
              </button>
              <button
                disabled={start + perPage >= results.length}
                className="rounded-lg border px-3 py-2 disabled:opacity-50"
                onClick={() => go(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
