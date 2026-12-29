"use client";
import Link from "@/components/shared/portal-link";
import {
  BASE_DOMAIN,
  validCooperativeSubdomain,
} from "@/lib/cooperative-domain-policy";
import { toast } from "sonner";
import { MemberCapacity } from "./member-capacity";
import { memberCapacity, type MemberUsage } from "@/lib/member-capacity";
import { lagosDate, planName } from "@/lib/platform-billing";
import type { Organization } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Building2,
  Search,
  Pause,
  Play,
  Ban,
  Copy,
  Trash2,
  Ellipsis,
  ChevronDown,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Account = Pick<
  Organization,
  | "id"
  | "name"
  | "cooperative_id"
  | "email"
  | "phone"
  | "portal_subdomain"
  | "subscription_plan"
  | "subscription_end_date"
  | "status"
> & { ready: boolean };
const actions = {
  paused: [
    "Pause access",
    "Temporarily block portal access until you resume it. The subscription dates stay the same.",
  ],
  suspended: [
    "Suspend access",
    "Block portal access until you lift the suspension. The subscription dates stay the same.",
  ],
  active: [
    "Restore access",
    "Allow sign-in again, subject to the current subscription and account permissions.",
  ],
  delete: [
    "Delete cooperative",
    "This permanently removes the cooperative and its linked accounts. You cannot undo this. Financial history and unresolved checkouts block deletion. Expired checkouts must be confirmed unpaid.",
  ],
};
type Change = keyof typeof actions;
const label = (o: Account) =>
  o.ready
    ? "Background check"
    : {
        pending: "Awaiting payment",
        active: "Active",
        approved: "Active",
        paused: "Paused",
        suspended: "Suspended",
        rejected: "Declined",
      }[o.status] || "Unknown";
export function OrganizationsList({
  organizations,
  memberUsage = {},
}: {
  organizations: Account[];
  memberUsage?: Record<string, MemberUsage>;
}) {
  const router = useRouter();
  const [query, search] = useState(""),
    [filter, setFilter] = useState("All statuses");
  const [selected, select] = useState<{ org: Account; action: Change } | null>(
    null,
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirmation, confirmText] = useState(""),
    [reason, setReason] = useState("");
  const deleting = selected?.action === "delete";
  const valid =
    !deleting ||
    (confirmation === "DELETE PERMANENTLY" && reason.trim().length > 0);
  function open(org: Account, action: Change) {
    setReason("");
    confirmText("");
    setError("");
    select({ org, action });
  }
  async function save() {
    if (!selected || busy || !valid) return;
    const { org, action } = selected;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        "/api/super_admin/organizations/" +
          (deleting ? "delete" : org.id + "/status"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            deleting
              ? {
                  organizationId: org.id,
                  confirmationText: confirmation,
                  deleteReason: reason.trim(),
                }
              : { status: action, previousStatus: org.status },
          ),
        },
      );
      const data = await res.json();
      if (!res.ok || !data.success)
        throw Error(data.error || "Please refresh and try again.");
      if (data.warning) toast.warning(data.warning);
      else toast.success(data.message || "Cooperative access updated.");
      select(null);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error && !(err instanceof SyntaxError)
          ? err.message
          : "Could not confirm this change. Refresh and check the account.",
      );
    } finally {
      setBusy(false);
    }
  }
  const matches = organizations.filter(
    (o) =>
      (filter === "All statuses" || filter === label(o)) &&
      [o.name, o.cooperative_id, o.portal_subdomain, o.email, o.phone].some(
        (v) => v?.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  return (
    <section className="space-y-4 pb-20">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border bg-white px-3 focus-within:ring-2 focus-within:ring-indigo-500">
          <Search className="size-4 text-slate-500" />
          <input
            className="h-11 min-w-0 flex-1 text-sm outline-none"
            placeholder="Search cooperatives"
            aria-label="Search cooperatives"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          className="rounded-xl border bg-white px-3 py-2 text-sm"
          value={filter}
          aria-label="Cooperative status"
          onChange={(e) => setFilter(e.target.value)}
        >
          {[
            "All statuses",
            "Active",
            "Background check",
            "Awaiting payment",
            "Paused",
            "Suspended",
            "Declined",
          ].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <p className="text-sm text-slate-600" aria-live="polite">
        {matches.length} of {organizations.length} cooperative
        {organizations.length === 1 ? "" : "s"}
      </p>
      {!matches.length && (
        <div className="rounded-2xl border bg-white p-8 text-center text-sm text-slate-600">
          No cooperatives match this view.
        </div>
      )}
      {matches.map((o) => {
        const state = label(o),
          usage = memberUsage[o.id],
          capacity = usage && memberCapacity(o.subscription_plan || "", usage);
        const host = validCooperativeSubdomain(o.portal_subdomain)
          ? o.portal_subdomain + "." + BASE_DOMAIN
          : null;
        return (
          <article
            key={o.id}
            className="rounded-2xl border bg-white p-4 text-sm shadow-sm sm:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 basis-64 gap-3">
                <div className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 sm:flex">
                  <Building2 size={22} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="min-w-0 break-words text-base font-semibold">
                      {o.name}
                    </h2>
                    <span
                      className={
                        "rounded-full px-2.5 py-1 text-xs font-medium " +
                        (state === "Active"
                          ? "bg-emerald-50 text-emerald-800"
                          : state === "Suspended" || state === "Declined"
                            ? "bg-rose-50 text-rose-800"
                            : "bg-amber-50 text-amber-900")
                      }
                    >
                      {state}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <button
                      type="button"
                      aria-label={"Copy ID for " + o.name}
                      className="inline-flex items-center gap-1.5 py-1 font-mono font-medium text-indigo-700"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(o.cooperative_id);
                          toast.success("Cooperative ID copied.");
                        } catch {
                          toast.error("Select the ID and copy it manually.");
                        }
                      }}
                    >
                      {o.cooperative_id}
                      <Copy size={13} />
                    </button>
                    <span className="break-all">
                      {host || "Portal address unassigned"}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex w-full gap-2 sm:w-auto">
                <Button
                  asChild
                  className="flex-1 bg-indigo-700 text-white hover:bg-indigo-800"
                >
                  <Link href={"/auth/super_admin/organizations/" + o.id}>
                    View cooperative
                  </Link>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={"More actions for " + o.name}
                    >
                      <Ellipsis />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    {o.ready && (
                      <DropdownMenuItem asChild>
                        <Link href="/auth/super_admin/approvals">
                          <ShieldCheck />
                          Background checks
                        </Link>
                      </DropdownMenuItem>
                    )}
                    {state === "Active" && (
                      <>
                        <DropdownMenuItem onSelect={() => open(o, "paused")}>
                          <Pause />
                          Pause access
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => open(o, "suspended")}>
                          <Ban />
                          Suspend access
                        </DropdownMenuItem>
                      </>
                    )}
                    {["paused", "suspended"].includes(o.status) && (
                      <DropdownMenuItem onSelect={() => open(o, "active")}>
                        <Play />
                        Restore access
                      </DropdownMenuItem>
                    )}
                    {(o.ready ||
                      ["active", "approved", "paused", "suspended"].includes(
                        o.status,
                      )) && <DropdownMenuSeparator />}
                    <DropdownMenuItem
                      className="text-rose-700 focus:text-rose-800"
                      onSelect={() => open(o, "delete")}
                    >
                      <Trash2 />
                      Delete cooperative
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-4 border-t pt-4 text-sm lg:grid-cols-[2fr_1fr_1fr]">
              <div className="col-span-2 min-w-0 lg:col-span-1">
                <dt className="mb-1 text-xs text-slate-500">Contact</dt>
                <dd className="break-all">
                  {[o.email, o.phone].filter(Boolean).join(" · ") || "—"}
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-xs text-slate-500">Plan</dt>
                <dd>{planName(o.subscription_plan)}</dd>
              </div>
              <div>
                <dt className="mb-1 text-xs text-slate-500">Term ends</dt>
                <dd>{lagosDate(o.subscription_end_date)}</dd>
              </div>
            </dl>
            {capacity && (
              <details className="group mt-4">
                <summary className="flex w-fit cursor-pointer list-none items-center gap-2 text-xs font-medium text-indigo-700">
                  Members · {capacity.total.toLocaleString()}
                  {typeof capacity.limit === "number" &&
                    " / " + capacity.limit.toLocaleString()}
                  <ChevronDown className="size-4 group-open:rotate-180" />
                </summary>
                <MemberCapacity
                  plan={o.subscription_plan || ""}
                  usage={usage}
                />
              </details>
            )}
          </article>
        );
      })}
      <Dialog
        open={!!selected}
        onOpenChange={(v) => {
          if (!v && !busy) select(null);
        }}
      >
        {selected && (
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{actions[selected.action][0]}?</DialogTitle>
              <DialogDescription>
                <strong className="mb-2 block break-words text-slate-800">
                  {selected.org.name} · {selected.org.cooperative_id}
                </strong>
                {actions[selected.action][1]}
              </DialogDescription>
            </DialogHeader>
            {deleting && (
              <>
                <label className="space-y-2 text-sm">
                  Reason for deletion
                  <Textarea
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="space-y-2 text-sm">
                  Type <strong>DELETE PERMANENTLY</strong> to confirm
                  <Input
                    autoComplete="off"
                    value={confirmation}
                    onChange={(e) => confirmText(e.target.value)}
                    disabled={busy}
                  />
                </label>
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-rose-700">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => select(null)}
              >
                Cancel
              </Button>
              <Button
                disabled={busy || !valid}
                variant={
                  deleting || selected.action === "suspended"
                    ? "destructive"
                    : "default"
                }
                onClick={save}
              >
                {busy ? "Saving…" : actions[selected.action][0]}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
