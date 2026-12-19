"use client";
import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Copy, UserRoundPlus, ShieldCheck, UsersRound } from "lucide-react";
import {
  type Officer,
  type Right,
  presets,
  keys,
  rights,
  validRights,
} from "@/lib/desk/policy";
import { call, card, date, field, tab, Notice, useAction } from "./common";
import { Tickets, Mail } from "./work";
const api = "/api/super_admin/team";
type Event = {
  id: number;
  actor_name: string;
  action: string;
  reference: string;
  created_at: string;
};
export function Team() {
  const { data, error, mutate } = useSWR<{
    team: Officer[];
    host: string;
    receiving: boolean;
    events: Event[];
  }>(api, call, { refreshInterval: 30000 });
  const [section, choose] = useState("Officers");
  const [seat, open] = useState(0);
  const { busy, run } = useAction();
  if (error || !data) return <Notice error={error} />;
  const rows = data.team;
  function action(a: Officer, op: string) {
    const prompt =
      op === "retire"
        ? "Remove this officer and free the seat? Their account will be retired and open work returned to the team."
        : op === "reset"
          ? "Revoke access and send a new one-time invitation to " +
            a.email +
            "?"
          : op === "suspend"
            ? "Suspend access and return open work to the team?"
            : "Restore this officer’s access?";
    if (!window.confirm(prompt)) return;
    void run(async () => {
      try {
        await call(api, { action: op, id: a.id, revision: a.revision });
        toast.success(op === "reset" ? "Invitation sent" : "Account updated");
      } finally {
        await mutate();
      }
    });
  }
  return (
    <div className="space-y-6 text-slate-900">
      <div>
        <h1 className="text-2xl font-semibold">Support team</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage officer access, follow up on issues and review team activity.
        </p>
      </div>
      <nav className="flex flex-wrap gap-1 border-b pb-3">
        {["Officers", "Email & tickets", "Website messages", "Activity"].map(
          (t) => (
            <button
              className={tab}
              key={t}
              aria-pressed={section === t}
              onClick={() => {
                choose(t);
                open(0);
              }}
            >
              {t}
            </button>
          ),
        )}
      </nav>
      {section === "Officers" && (
        <>
          <div
            className={
              card + " flex flex-wrap items-center justify-between gap-3"
            }
          >
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck size={18} className="text-emerald-600" />
                Private staff sign-in
              </h2>
              <p className="mt-2 break-all text-sm text-slate-600">
                {data.host ? "https://" + data.host : "Address not configured"}
              </p>
            </div>
            <Button
              variant="outline"
              disabled={!data.host}
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText("https://" + data.host);
                  toast.success("Address copied");
                })
              }
            >
              <Copy size={15} /> Copy address
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <UsersRound size={19} />
            <h2 className="font-semibold">Officer accounts</h2>
            <span className="ml-auto text-sm text-slate-500">
              {rows.length} of 2 seats used
            </span>
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            {[1, 2].map((i) => {
              const a = rows.find((x) => x.seat === i);
              return (
                <section key={i} className={card + " flex flex-col gap-4"}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-widest text-slate-500">
                      Seat 0{i}
                    </span>
                    <span
                      className={
                        "rounded-full px-3 py-1 text-xs font-medium capitalize " +
                        (a?.state === "active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600")
                      }
                    >
                      {a?.state === "invited" &&
                      a.invite_until &&
                      Date.parse(a.invite_until) < Date.now()
                        ? "Invite expired"
                        : a?.state || "Available"}
                    </span>
                  </div>
                  {a ? (
                    <>
                      <div>
                        <h3 className="text-lg font-semibold">{a.name}</h3>
                        <p className="break-all text-sm text-slate-500">
                          {a.email}
                        </p>
                      </div>
                      <div className="text-sm">
                        {a.title}
                        <p className="mt-1 text-xs text-slate-500">
                          {a.permissions.length} permissions ·{" "}
                          {a.last_seen
                            ? Date.parse(a.last_seen) > Date.now() - 120000
                              ? "Online"
                              : "Last seen " + date(a.last_seen)
                            : "Offline"}
                        </p>
                      </div>
                      <div className="mt-auto flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => open(i)}>
                          Edit access
                        </Button>
                        {a.state !== "invited" && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              action(
                                a,
                                a.state === "active" ? "suspend" : "resume",
                              )
                            }
                          >
                            {a.state === "active" ? "Suspend" : "Resume"}
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => action(a, "reset")}
                        >
                          {a.state === "invited"
                            ? "Resend invite"
                            : "Reset access"}
                        </Button>
                        <button
                          className="px-2 text-sm text-red-700"
                          disabled={busy}
                          onClick={() => action(a, "retire")}
                        >
                          Remove
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <h3 className="font-semibold">{presets[i - 1].title}</h3>
                      <p className="text-sm leading-6 text-slate-500">
                        {i === 1
                          ? "Handle customer questions across WhatsApp, live chat and email."
                          : "Investigate reported issues, check delivery errors and follow up on tickets."}
                      </p>
                      <Button
                        className="mt-auto self-start"
                        disabled={!data.host}
                        onClick={() => open(i)}
                      >
                        <UserRoundPlus size={16} />
                        Add officer
                      </Button>
                    </>
                  )}
                </section>
              );
            })}
          </div>
          {seat > 0 && (
            <Editor
              key={seat}
              seat={seat}
              initial={rows.find((x) => x.seat === seat)}
              close={() => open(0)}
              reload={() => mutate()}
            />
          )}
          <p className="text-sm leading-6 text-slate-500">
            Every officer signs in with a password and a one-time email code.
            Editing permissions ends the current session. Removing access
            releases affected conversations and escalates open tickets.
          </p>
        </>
      )}
      {section === "Email & tickets" && (
        <Tickets api={api} me="owner" owner canResolve />
      )}
      {section === "Website messages" && (
        <Mail owner receiving={data.receiving} api={api} permissions={keys} />
      )}
      {section === "Activity" && (
        <section className={card}>
          <h2 className="mb-4 font-semibold">Recent activity · WAT</h2>
          {!data.events.length && (
            <p className="text-sm text-slate-500">
              Events appear here when you invite an officer.
            </p>
          )}
          {data.events.map((e) => (
            <div
              key={e.id}
              className="flex flex-wrap justify-between gap-1 border-t py-3 text-sm"
            >
              <div>
                <strong>{e.actor_name}</strong>
                <p className="text-slate-600">
                  {e.action}
                  {e.reference && /^\d+$/.test(e.reference)
                    ? " #" + e.reference
                    : ""}
                </p>
              </div>
              <time className="text-xs text-slate-500">
                {date(e.created_at)}
              </time>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
function Editor({
  seat,
  initial,
  close,
  reload,
}: {
  seat: number;
  initial?: Officer;
  close: () => void;
  reload: () => Promise<unknown>;
}) {
  const [a] = useState(initial),
    [role, setRole] = useState(a?.title ?? presets[seat - 1].title),
    [p, set] = useState<Right[]>(
      a?.permissions ?? presets[seat - 1].permissions,
    );
  const { busy, run } = useAction();
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-3"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Officer access"
        className={
          card +
          " max-h-[94dvh] w-full max-w-xl space-y-4 overflow-y-auto text-sm"
        }
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          void run(async () => {
            try {
              await call(api, {
                ...f,
                title: role,
                permissions: p,
                ...(a
                  ? { action: "edit", id: a.id, revision: a.revision }
                  : { action: "invite", seat }),
              });
              toast.success(a ? "Access updated" : "Invitation sent");
              close();
            } finally {
              await reload();
            }
          });
        }}
      >
        <h2 className="text-lg font-semibold">
          {a ? "Edit access" : "Invite an officer"}
        </h2>
        <label className="block">
          Full name
          <input
            required
            minLength={2}
            maxLength={70}
            className={field}
            name="name"
            defaultValue={a?.name}
          />
        </label>
        <label className="block">
          Individual email
          <input
            required
            readOnly={!!a}
            type="email"
            name="email"
            className={field}
            defaultValue={a?.email}
          />
        </label>
        <label className="block">
          Job title
          <input
            required
            minLength={2}
            maxLength={70}
            className={field}
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
        </label>
        <fieldset>
          <legend className="mb-2 font-semibold">Permissions</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {keys.map((k) => (
              <label
                className="flex items-start gap-2 rounded-lg border p-2.5 text-xs leading-5"
                key={k}
              >
                <input
                  type="checkbox"
                  className="mt-1 accent-blue-600"
                  checked={p.includes(k)}
                  onChange={(e) =>
                    set(e.target.checked ? [...p, k] : p.filter((x) => x !== k))
                  }
                />
                {rights[k]}
              </label>
            ))}
          </div>
        </fieldset>
        {!validRights(p) && (
          <p className="text-red-700">
            Choose at least one permission. Replies require inbox access. For
            direct email, grant ticket access and the relevant mailbox. Add
            reply and resolution permissions for officers who handle requests.
            Resolution requires access to tickets, WhatsApp replies or live
            chat.
          </p>
        )}
        <p className="text-xs leading-5 text-slate-500">
          {a
            ? "To change an officer’s email, remove this account and invite a new one."
            : "The invitation link expires in 24 hours. Check the address before sending."}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={close}>
            Cancel
          </Button>
          <Button disabled={busy || !validRights(p)} type="submit">
            {a ? "Save permissions" : "Send invitation"}
          </Button>
        </div>
      </form>
    </div>
  );
}
