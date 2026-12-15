"use client";
import { SectionLoading } from "@/components/shared/page-loading";
import { ClientDevice } from "@/components/console/client-device";
import { SignInLocation } from "@/components/console/sign-in-location";
import { isSignInEvent } from "@/lib/sign-in-location";
import { useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Download, RefreshCw, Activity } from "lucide-react";
interface Event {
  id: string;
  event: string;
  outcome: string;
  actor_email: string;
  created_at: string;
  ip_address?: string;
  ip_source?: string;
  user_agent?: string;
  details?: { login_location?: unknown };
}
interface LogData {
  events: Event[];
  policy: {
    tier: string;
    days: number;
    limit: number;
    filters: boolean;
    export: boolean;
  };
}
const formatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Lagos",
});
export function CooperativeActivityLog({
  organizationId,
  initialData,
}: {
  organizationId: string;
  initialData?: LogData;
}) {
  const [outcome, setOutcome] = useState("all");
  const { data, error, mutate, isValidating } = useSWR<LogData>(
    "/api/cooperative/activity?organizationId=" +
      organizationId +
      "&outcome=" +
      outcome,
    async (url: string) => {
      const r = await fetch(url, { cache: "no-store", credentials: "include" });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      return d;
    },
    {
      fallbackData: outcome === "all" ? initialData : undefined,
      revalidateOnMount: !initialData,
      shouldRetryOnError: false,
    },
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-5">
        <div>
          <p className="text-sm font-medium">
            {data
              ? `${data.policy.days}-day history · Up to ${data.policy.limit} events`
              : "Loading activity…"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            All plans include activity logs. Times are shown in WAT.
          </p>
        </div>
        <div className="flex gap-2">
          {data?.policy.filters && (
            <select
              aria-label="Filter activity outcome"
              className="rounded-md border px-3 text-sm"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
            >
              <option value="all">All outcomes</option>
              <option value="success">Success</option>
              <option value="failure">Failure</option>
              <option value="info">Information</option>
            </select>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={isValidating}
            onClick={() => mutate()}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          {data?.policy.export && (
            <Button size="sm" asChild>
              <a
                href={
                  "/api/cooperative/activity?format=csv&organizationId=" +
                  organizationId
                }
              >
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </a>
            </Button>
          )}
        </div>
      </div>
      {data && !data.policy.export && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-100 bg-teal-50 p-4 text-xs text-teal-900">
          <p>
            {data.policy.filters
              ? "Premium adds a 365-day history and CSV export."
              : "Standard adds a 90-day history, outcome filters and request details. Premium adds export and a 365-day history."}
          </p>
          <Link
            href="/auth/cooperative/subscription"
            className="font-semibold underline underline-offset-4"
          >
            Compare plans
          </Link>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border bg-white">
        {error ? (
          <p role="alert" className="p-8 text-sm text-red-700">
            {error.message}
          </p>
        ) : !data ? (
          <SectionLoading label="Loading activity" />
        ) : !data.events.length ? (
          <div className="p-12 text-center">
            <Activity className="mx-auto mb-3 h-7 w-7 text-slate-300" />
            <p className="text-sm text-slate-500">
              No activity recorded in this period.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs text-slate-500">
                <tr>
                  {[
                    "Time · WAT",
                    "Account",
                    "Activity",
                    "Outcome",
                    "Sign-in security",
                  ].map((c) => (
                    <th
                      key={c}
                      className="whitespace-nowrap px-5 py-3 font-medium"
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.events.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                      {formatter.format(new Date(e.created_at))}
                    </td>
                    <td className="px-5 py-4 text-xs">
                      {e.actor_email ||
                        (isSignInEvent(e.event)
                          ? "Unidentified sign-in"
                          : "System")}
                    </td>
                    <td className="px-5 py-4 text-xs">
                      {e.event.replaceAll(".", " / ").replaceAll("_", " ")}
                    </td>
                    <td className="px-5 py-4 text-xs capitalize">
                      {e.outcome}
                    </td>
                    {data.policy.filters || isSignInEvent(e.event) ? (
                      <td className="px-5 py-4 text-xs">
                        <span className="font-mono">
                          {e.ip_address || "Unavailable"}
                        </span>
                        <span className="mt-1 block text-[10px] text-slate-400">
                          {e.ip_source?.replaceAll("_", " ")}
                        </span>
                        {data.policy.filters && (
                          <ClientDevice userAgent={e.user_agent} />
                        )}
                        {isSignInEvent(e.event) && (
                          <SignInLocation value={e.details?.login_location} />
                        )}
                      </td>
                    ) : (
                      <td className="px-5 py-4 text-xs text-slate-400">—</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
