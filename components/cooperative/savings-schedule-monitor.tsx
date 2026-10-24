"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export function SavingsScheduleMonitor() {
  const [q, setQ] = useState(""),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0),
    [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError("");
    fetch(
      `/api/cooperative/savings-schedules?q=${encodeURIComponent(search)}&page=${page}`,
      { cache: "no-store", signal: c.signal },
    )
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        setData(d);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [search, page, refresh]);
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        View member-authorized schedules for personal goals and cooperative
        programmes. Members control their authorizations; no deductions are
        created from this page.
      </p>
      <form
        className="flex gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setSearch(q.trim());
          setRefresh((v) => v + 1);
        }}
      >
        <Label htmlFor="schedule-member-search" className="sr-only">
          Member ID or name
        </Label>
        <Input
          id="schedule-member-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Member ID or name"
          maxLength={80}
        />
        <Button disabled={loading}>Search</Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {loading && <p role="status">Loading schedules…</p>}
      {data?.schedules.map((s: any) => (
        <article key={s.id} className="rounded-xl border bg-card p-5">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                {s.target_name}
                <span className="mt-1 block text-sm font-normal text-muted-foreground">
                  {s.members?.full_name} · {s.members?.member_id}
                </span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {s.target_kind === "goal"
                  ? "Personal savings"
                  : "Cooperative programme"}{" "}
                · {s.status}
              </p>
            </div>
            <p className="font-semibold">
              NGN{" "}
              {Number(s.amount).toLocaleString("en-NG", {
                minimumFractionDigits: 2,
              })}{" "}
              · {s.frequency}
            </p>
          </div>
          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <p>
              Next date:{" "}
              {s.status === "active" ? s.next_run_date : "Paused or completed"}
            </p>
            <p>Last run: {s.last_run_date || "Not processed yet"}</p>
            <p>End date: {s.end_date || "Until target or cancellation"}</p>
            <p>
              Last result:{" "}
              {s.last_result?.replaceAll("_", " ") || "Awaiting first run"}
            </p>
          </div>
        </article>
      ))}
      {data && !data.schedules.length && (
        <p className="rounded-xl border p-6 text-muted-foreground">
          No matching automatic savings schedules.
        </p>
      )}
      <div className="flex gap-3">
        <Button
          variant="outline"
          disabled={loading || page === 0}
          onClick={() => setPage((v) => v - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          disabled={loading || !data?.hasMore}
          onClick={() => setPage((v) => v + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
