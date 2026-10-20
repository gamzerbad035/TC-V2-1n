"use client";
import { isSignInEvent } from "@/lib/sign-in-location";
import { SignInLocation } from "@/components/console/sign-in-location";
import { useEffect, useState } from "react";
import { RefreshCw, ShieldCheck, ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
type Event = {
  id: string;
  actor_email: string | null;
  actor_kind: string;
  event: string;
  outcome: string;
  ip_address: string | null;
  ip_source: string;
  user_agent: string | null;
  created_at: string;
  details: Record<string, unknown>;
};
const date = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Africa/Lagos",
});
export function ActivityLog() {
  const [events, setEvents] = useState<Event[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(0),
    [kind, setKind] = useState("all"),
    [outcome, setOutcome] = useState("all"),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    fetch(
      `/api/super_admin/activity?page=${page}&kind=${kind}&outcome=${outcome}`,
      { signal: abort.signal, cache: "no-store" },
    )
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.error);
        setEvents(data.events);
        setTotal(data.total);
        setError("");
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [page, kind, outcome, revision]);
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              Administrator activity
            </CardTitle>
            <p className="mt-2 text-xs text-slate-500">
              Times shown in West Africa Time (UTC+1). Recording begins with
              this release.
            </p>
          </div>
          <Button variant="outline" onClick={() => setRevision((x) => x + 1)}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <label className="text-xs text-slate-500">
            Account type
            <select
              aria-label="Filter account type"
              className="ml-2 rounded-md border bg-white p-2 text-sm text-slate-700"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">All administrators</option>
              <option value="platform">Platform</option>
              <option value="cooperative">Cooperative</option>
            </select>
          </label>
          <label className="text-xs text-slate-500">
            Outcome
            <select
              aria-label="Filter outcome"
              className="ml-2 rounded-md border bg-white p-2 text-sm text-slate-700"
              value={outcome}
              onChange={(e) => {
                setOutcome(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">All outcomes</option>
              <option value="success">Success</option>
              <option value="failure">Failure</option>
              <option value="info">Information</option>
            </select>
          </label>
        </div>
      </CardHeader>
      <CardContent>
        {error ? (
          <p role="alert" className="py-8 text-sm text-red-700">
            {error}
          </p>
        ) : loading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading activity…
          </p>
        ) : !events.length ? (
          <div className="rounded-xl border border-dashed py-14 text-center">
            <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium">No matching activity yet</p>
            <p className="mt-2 text-xs text-slate-500">
              New administrator sign-ins and console actions appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-[11px] uppercase tracking-wider text-slate-400">
                  {[
                    "Time · WAT",
                    "Administrator",
                    "Event",
                    "IP address",
                    "Result",
                  ].map((h) => (
                    <th
                      key={h}
                      className="whitespace-nowrap px-3 py-3 font-medium"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id} className="border-b last:border-0">
                    <td className="whitespace-nowrap px-3 py-5 text-xs text-slate-500">
                      <time dateTime={e.created_at}>
                        {date.format(new Date(e.created_at))}
                      </time>
                    </td>
                    <td className="px-3 py-4">
                      <p className="max-w-60 truncate font-medium">
                        {e.actor_email || "Unidentified attempt"}
                      </p>
                      <p className="mt-1 text-xs capitalize text-slate-400">
                        {e.actor_kind}
                      </p>
                    </td>
                    <td className="px-3 py-4">
                      <p className="whitespace-nowrap text-xs font-medium">
                        {e.event.replaceAll(".", " / ").replaceAll("_", " ")}
                      </p>
                      <details className="mt-1 text-xs text-slate-400">
                        <summary className="cursor-pointer">
                          Device details
                        </summary>
                        <p className="mt-2 max-w-sm break-words leading-5">
                          {e.user_agent || "Device unavailable"}
                        </p>
                      </details>
                    </td>
                    <td className="px-3 py-4 font-mono text-xs">
                      <p>{e.ip_address || "Unavailable"}</p>
                      <p className="mt-1 font-sans text-[10px] text-slate-400">
                        {e.ip_source === "trusted_proxy"
                          ? "Trusted proxy"
                          : e.ip_source === "reported_header"
                            ? "Reported header"
                            : "Not provided"}
                      </p>
                      {isSignInEvent(e.event) && (
                        <SignInLocation value={e.details?.login_location} />
                      )}
                    </td>
                    <td className="px-3 py-4">
                      <Badge
                        variant="outline"
                        className={
                          e.outcome === "failure"
                            ? "text-red-700"
                            : e.outcome === "success"
                              ? "text-emerald-700"
                              : "text-slate-500"
                        }
                      >
                        {e.outcome}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <span className="text-xs text-slate-500">
            {total} events · Page {page + 1}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0 || loading}
              onClick={() => setPage((p) => p - 1)}
            >
              <ArrowLeft className="mr-2 h-3 w-3" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={(page + 1) * 50 >= total || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ArrowRight className="ml-2 h-3 w-3" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
