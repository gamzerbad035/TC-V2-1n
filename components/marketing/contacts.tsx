"use client";
import { useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
const api = "/api/super_admin/marketing/contacts";
type Item = {
  id?: string;
  email: string;
  message?: string;
  created_at?: string;
  resolved?: boolean;
  confirmed_at?: string;
};
export function Contacts({ refresh }: { refresh: () => void }) {
  const [view, show] = useState("enquiries"),
    [offset, page] = useState(0),
    [busy, wait] = useState(false);
  const { data, error, mutate } = useSWR<{ items: Item[]; count: number }>(
    api + "?view=" + view + "&offset=" + offset,
    async (url: string) => {
      const r = await fetch(url);
      if (!r.ok) throw Error();
      return r.json();
    },
  );
  async function resolve(item: Item) {
    wait(true);
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, resolved: !item.resolved }),
      });
      if (!res.ok) throw Error();
      await mutate();
      refresh();
    } catch {
      toast.error("Unable to update this enquiry.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {["enquiries", "subscribers"].map((k) => (
          <Button
            size="sm"
            key={k}
            variant={view === k ? "default" : "outline"}
            onClick={() => {
              show(k);
              page(0);
            }}
          >
            {k === "enquiries" ? "Enquiries" : "Website subscribers"}
          </Button>
        ))}
      </div>
      <p className="text-sm text-slate-600">
        {view === "enquiries"
          ? "Only confirmed enquiries appear here. Sending an enquiry alone does not subscribe anyone."
          : "Visitors who confirmed their newsletter subscription by email."}
      </p>
      {error ? (
        <Button onClick={() => mutate()}>Retry</Button>
      ) : !data ? (
        <p>Opening contacts…</p>
      ) : (
        <div className="divide-y rounded-2xl border bg-white">
          {!data.count && (
            <p className="p-8 text-center text-sm">No {view} yet.</p>
          )}
          {data.items.map((item) => (
            <article
              key={item.id || item.email}
              className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm"
            >
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="break-all font-semibold">{item.email}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {item.message
                    ? item.resolved
                      ? "Resolved"
                      : "Open"
                    : "Subscribed"}{" "}
                  ·{" "}
                  {new Date(
                    (item.created_at || item.confirmed_at)!,
                  ).toLocaleDateString("en-GB", {
                    dateStyle: "medium",
                    timeZone: "Africa/Lagos",
                  })}
                </p>
                {item.message && (
                  <p className="mt-3 whitespace-pre-wrap break-words leading-6">
                    {item.message}
                  </p>
                )}
              </div>
              {item.message && (
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline">
                    <a
                      href={
                        "mailto:" +
                        encodeURIComponent(item.email).replace("%40", "@") +
                        "?subject=Your%20CoovantaOS%20enquiry"
                      }
                    >
                      Reply by email
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => resolve(item)}
                  >
                    {item.resolved ? "Reopen" : "Mark resolved"}
                  </Button>
                </div>
              )}
            </article>
          ))}
          {data.count > 20 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <Button
                disabled={!offset}
                variant="outline"
                onClick={() => page(offset - 20)}
              >
                Previous
              </Button>
              {offset + 1}–{Math.min(offset + 20, data.count)} of {data.count}
              <Button
                disabled={offset + 20 >= data.count}
                variant="outline"
                onClick={() => page(offset + 20)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
