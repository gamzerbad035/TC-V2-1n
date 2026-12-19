"use client";
import { SectionLoading } from "@/components/shared/page-loading";
import { useRef, useState, useEffect } from "react";
import useSWR from "swr";
import Link from "@/components/shared/portal-link";
import { usePortalHref } from "@/components/auth/portal-host";
import {
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
  Mail,
  Search,
  Copy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DUTIES,
  dutyLabel,
  dutyGrants,
  type Duty,
  staffPlan,
} from "@/lib/staff-permissions";
import { toast } from "sonner";
interface Props {
  staff?: any[];
  members?: any[];
  organizationId: string;
  organizationSlug?: string;
  cooperativeId: string;
  currentUserId: string;
  plan?: string;
}
const blank = { full_name: "", email: "", phone: "", duties: [] as Duty[] };
export function CooperativeStaffManagement({
  cooperativeId,
  currentUserId,
  plan = "trial",
}: Props) {
  const portalHref = usePortalHref();
  const staffPath = portalHref("/staff/login");
  const [form, setForm] = useState(blank),
    [open, setOpen] = useState(false),
    [pending, setPending] = useState(false),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [error, setError] = useState(""),
    [change, setChange] = useState<any>(null),
    [duties, setDuties] = useState<Duty[]>([]),
    [loginUrl, setLoginUrl] = useState("/staff/login");
  const busy = useRef(false);
  useEffect(() => {
    setLoginUrl(new URL(staffPath, window.location.origin).href);
  }, [staffPath]);
  const {
    data,
    error: loadError,
    isValidating,
    mutate,
  } = useSWR(
    "/api/cooperative/staff",
    async (url) => {
      const response = await fetch(url, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      return result;
    },
    { shouldRetryOnError: false, revalidateOnFocus: true },
  );
  const policy = staffPlan(plan);
  const staff = data?.staff || [];
  const seats = data?.seats;
  const rows = staff.filter(
    (row: any) =>
      (filter === "all" || row.duties?.includes(filter)) &&
      `${row.full_name} ${row.email}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const run = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      await action();
      void mutate();
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Action unavailable.";
      setError(message);
      toast.error(message);
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const create = () =>
    run(async () => {
      if (!form.duties.length)
        throw Error("Select at least one responsibility.");
      const response = await fetch("/api/cooperative/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      toast[result.invitationSent ? "success" : "warning"](result.message);
      setOpen(false);
      setForm(blank);
    });
  const update = () =>
    run(async () => {
      if (!change) return;
      if (change.action === "role" && !duties.length)
        throw Error("Select at least one responsibility.");
      const response = await fetch(`/api/cooperative/staff/${change.row.id}`, {
        method: change.action === "retire" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body:
          change.action === "retire"
            ? undefined
            : JSON.stringify(
                change.action === "role"
                  ? { duties }
                  : { status: change.action },
              ),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      toast.success(
        result.message || "Staff account retired; history retained.",
      );
      setChange(null);
    });
  const invite = (row: any) =>
    run(async () => {
      const response = await fetch(
        `/api/cooperative/staff/${row.id}/login-url`,
        { method: "POST" },
      );
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      toast.success(result.message);
      setChange(null);
    });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        `Staff sign-in: ${new URL(staffPath, window.location.origin).href}\nCooperative ID: ${cooperativeId}`,
      );
      toast.success("Staff login instructions copied.");
    } catch {
      toast.error(
        "Unable to copy. Select the displayed login address manually.",
      );
    }
  };
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Active staff",
            value: data
              ? staff.filter(
                  (r: any) =>
                    r.status === "active" && !r.retired && !r.is_primary_admin,
                ).length
              : "—",
          },
          {
            label: "Allocated seats · includes owners",
            value: seats
              ? `${seats.used} / ${seats.limit ?? "Unlimited"}`
              : "—",
          },
          {
            label: "Defined responsibilities",
            value: Object.keys(DUTIES).length,
          },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border bg-white p-6">
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className="mt-3 text-3xl font-semibold">{card.value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#062363] p-6 text-white">
        <div>
          <p className="text-xs uppercase tracking-wider text-blue-300">
            Staff access
          </p>
          <p className="mt-2 font-mono text-xl">{cooperativeId}</p>
          <p className="mt-2 break-all text-xs text-blue-100">{loginUrl}</p>
          <p className="mt-2 max-w-2xl text-xs leading-5 text-blue-200">
            Staff use their own verified email and password. Setup links are
            emailed directly. Member passwords are separate. Suspending or
            changing responsibilities revokes previous staff sessions.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={copy}
          className="bg-white text-blue-950"
        >
          <Copy className="mr-2 h-4 w-4" />
          Copy login instructions
        </Button>
      </div>
      {!policy.enabled && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"
        >
          Staff access requires an active Standard or Premium subscription. You
          can still review, suspend and retire existing accounts.{" "}
          <Link
            className="ml-2 underline"
            href="/auth/cooperative/subscription"
          >
            View upgrade options
          </Link>
        </div>
      )}
      {seats && seats.limit !== null && seats.used > seats.limit && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"
        >
          Your account has more allocated staff seats than the current plan
          allows. Access is limited to the earliest allocated accounts. Retire
          unused staff accounts or upgrade to restore additional access.
        </div>
      )}
      <section className="overflow-hidden rounded-2xl border bg-white">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b p-5">
          <div>
            <h2 className="text-lg font-semibold">Staff access register</h2>
            <p className="mt-1 text-xs text-slate-500">
              Inactive and suspended accounts retain their seat until retired.
              Owner accounts are protected.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={isValidating}
              onClick={() => mutate()}
              aria-label="Refresh staff"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button
              disabled={
                !policy.enabled ||
                !data ||
                (seats?.limit !== null && seats?.used >= seats?.limit)
              }
              onClick={() => {
                setOpen(true);
                setError("");
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add staff
            </Button>
          </div>
        </header>
        <div className="flex flex-wrap gap-3 border-b p-5">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search staff"
            placeholder="Search name or email…"
            className="max-w-xs"
          />
          <select
            aria-label="Filter staff responsibilities"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="rounded-md border bg-white px-3 text-sm"
          >
            <option value="all">All responsibilities</option>
            {Object.entries(DUTIES).map(([key, value]) => (
              <option key={key} value={key}>
                {value.label}
              </option>
            ))}
          </select>
          <Link
            href="/auth/cooperative/staff-monitoring"
            className="ml-auto self-center text-sm text-blue-800 underline"
          >
            Staff activity & assessments
          </Link>
        </div>
        {loadError ? (
          <div role="alert" className="p-8 text-sm text-red-700">
            {loadError.message}{" "}
            <Button variant="outline" onClick={() => mutate()}>
              Retry
            </Button>
          </div>
        ) : !data ? (
          <SectionLoading label="Loading staff accounts" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  {[
                    "Staff member",
                    "Responsibility",
                    "Access",
                    "Last sign-in",
                    "Actions",
                  ].map((label) => (
                    <th key={label} className="p-4 font-medium">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row: any) => {
                  const protectedAccount =
                    row.is_primary_admin ||
                    row.user_id === currentUserId ||
                    seats?.ownerUserIds?.includes(row.user_id);
                  return (
                    <tr key={row.id} className="border-t align-top">
                      <td className="p-4">
                        <p className="font-medium">{row.full_name}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {row.email}
                        </p>
                      </td>
                      <td className="max-w-xs p-4">
                        <p>
                          {protectedAccount
                            ? "Cooperative owner"
                            : row.duties?.length
                              ? dutyLabel(row.duties)
                              : "No assigned tasks"}
                        </p>
                        {!protectedAccount && row.duties?.length > 0 && (
                          <p className="mt-1 text-xs text-slate-500">
                            {dutyGrants(row.duties).includes("decide_loans")
                              ? "Can approve or decline loans"
                              : "No loan decisions"}
                          </p>
                        )}
                      </td>
                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs ${row.status === "active" && !row.retired ? "bg-blue-50 text-blue-800" : "bg-slate-100 text-slate-500"}`}
                        >
                          {row.retired
                            ? "Retired"
                            : seats?.allowedIds &&
                                !seats.allowedIds.includes(row.id) &&
                                !protectedAccount
                              ? "Outside plan allocation"
                              : row.status}
                        </span>
                      </td>
                      <td className="p-4 text-xs text-slate-500">
                        {row.last_login
                          ? new Date(row.last_login).toLocaleString("en-NG", {
                              timeZone: "Africa/Lagos",
                            })
                          : "No sign-in recorded"}
                      </td>
                      <td className="p-4">
                        {protectedAccount || row.retired ? (
                          <span className="text-xs text-slate-400">
                            {protectedAccount
                              ? "Protected owner"
                              : "History retained"}
                          </span>
                        ) : (
                          <div className="flex max-w-xs flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              onClick={() => {
                                setDuties(row.duties || []);
                                setChange({ row, action: "role" });
                                setError("");
                              }}
                            >
                              Edit responsibilities
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              onClick={() => {
                                setChange({
                                  row,
                                  action:
                                    row.status === "active"
                                      ? "suspended"
                                      : "active",
                                });
                                setError("");
                              }}
                            >
                              {row.status === "active" ? "Suspend" : "Activate"}
                            </Button>
                            {row.status === "active" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={pending}
                                onClick={() => {
                                  setChange({ row, action: "invite" });
                                  setError("");
                                }}
                              >
                                Send setup email
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={pending}
                                onClick={() => {
                                  setChange({ row, action: "retire" });
                                  setError("");
                                }}
                              >
                                Retire account
                              </Button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="p-10 text-center text-sm text-slate-500">
                No staff accounts match this view.
              </p>
            )}
          </div>
        )}
      </section>
      <section className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
        {Object.entries(DUTIES).map(([key, value]) => (
          <div key={key} className="rounded-xl border bg-white p-5">
            <ShieldCheck className="mb-3 h-5 w-5 text-blue-700" />
            <h3 className="text-sm font-semibold">{value.label}</h3>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              {value.description}
            </p>
          </div>
        ))}
      </section>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy.current) setOpen(value);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add staff access</DialogTitle>
            <DialogDescription>
              The recipient receives a secure setup email and chooses their own
              password. No password is shared with the cooperative.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {(["full_name", "email", "phone"] as const).map((field) => (
              <div key={field} className="space-y-2">
                <Label htmlFor={"staff-" + field}>
                  {field === "full_name"
                    ? "Full name"
                    : field === "email"
                      ? "Staff email"
                      : "Phone (optional)"}
                </Label>
                <Input
                  id={"staff-" + field}
                  type={field === "email" ? "email" : "text"}
                  value={form[field]}
                  maxLength={
                    field === "full_name" ? 150 : field === "email" ? 254 : 25
                  }
                  disabled={pending}
                  onChange={(event) =>
                    setForm({ ...form, [field]: event.target.value })
                  }
                />
              </div>
            ))}
            <Responsibilities
              value={form.duties}
              disabled={pending}
              set={(duties) => setForm({ ...form, duties })}
            />
            <p className="text-xs text-slate-500">
              The setup link can also reset an existing CoovantaOS login for
              this email. Only its recipient can complete setup.
            </p>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={pending || !form.full_name.trim() || !form.email}
              onClick={create}
            >
              {pending ? "Creating…" : "Create & send setup email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(change)}
        onOpenChange={(value) => {
          if (!value && !busy.current) setChange(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {change?.action === "invite"
                ? "Send setup email"
                : change?.action === "retire"
                  ? "Retire staff access"
                  : change?.action === "role"
                    ? "Edit responsibilities"
                    : "Confirm access change"}
            </DialogTitle>
            <DialogDescription>
              {change?.row.full_name} · {change?.row.email}
            </DialogDescription>
          </DialogHeader>
          {change?.action === "role" ? (
            <div className="space-y-2">
              <Responsibilities
                value={duties}
                disabled={pending}
                set={setDuties}
              />
              <p className="text-sm text-slate-500">
                Existing staff sessions will stop working. The staff member must
                sign in again.
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              {change?.action === "retire"
                ? "Retirement permanently disables this staff identity and frees its seat. Existing activity history is retained."
                : change?.action === "invite"
                  ? "A one-time setup link will be emailed to this staff address. No secret link is returned to you."
                  : change?.action === "active"
                    ? "Restore staff access for the assigned role. The staff member must sign in again."
                    : "Suspend access now. Existing staff sessions will no longer be accepted."}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setChange(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                change?.action === "invite" ? invite(change.row) : update()
              }
            >
              {pending ? "Processing…" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Responsibilities({
  value,
  set,
  disabled,
}: {
  value: Duty[];
  set: (v: Duty[]) => void;
  disabled: boolean;
}) {
  const access = dutyGrants(value);
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="font-semibold text-[#062363]">
        Responsibilities · {value.length} selected
      </legend>
      <p className="text-xs text-slate-600">
        Choose one or more duties for this staff seat. Operations administrator
        includes every duty and is selected on its own.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {(
          [
            "support",
            "cashier",
            "assessment",
            "loan_officer",
            "account_officer",
            "auditor",
            "admin",
          ] as Duty[]
        ).map((k) => {
          const checked = value.includes(k);
          return (
            <label
              key={k}
              className={
                "flex cursor-pointer items-start gap-3 rounded-xl border p-3 " +
                (checked ? "border-blue-500 bg-blue-50" : "bg-white")
              }
            >
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0 accent-blue-700"
                checked={checked}
                onChange={() =>
                  set(
                    checked
                      ? value.filter((v) => v !== k)
                      : k === "admin"
                        ? [k]
                        : [...value.filter((v) => v !== "admin"), k],
                  )
                }
              />
              <span>
                <span className="block text-sm font-medium">
                  {DUTIES[k].label}
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-600">
                  {DUTIES[k].description}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {value.length > 0 && (
        <div
          className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-700"
          aria-live="polite"
        >
          <strong>Combined access</strong>
          <p>
            {access
              .map(
                (k) =>
                  ({
                    overview: "Overview",
                    support: "Live support",
                    members: "Members",
                    loans: "Loan records",
                    recommend: "Assessments",
                    decide_loans: "Loan decisions",
                    transactions: access.includes("reports")
                      ? "Transactions"
                      : "Verified deposits",
                    audit: "Activity history",
                    reports: "Reports and exports",
                  })[k],
              )
              .join(" · ")}
          </p>
          {access.includes("decide_loans") && (
            <p className="mt-1 font-medium text-amber-800">
              This staff member can approve or decline loans. Only the owner can
              release funds.
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
