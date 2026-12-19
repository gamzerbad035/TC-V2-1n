"use client";
import { useEffect, useState } from "react";
import { SWRConfig } from "swr";
import { Headset, ShieldCheck, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WhatsAppInbox } from "@/components/owner/whatsapp-inbox";
import { LiveSupport } from "@/components/support/live-support";
import { Mail, Tickets, Tools } from "./work";
import { call, field, card, tab, useAction } from "./common";
import { type Right } from "@/lib/desk/policy";
type Profile = {
  id: string;
  name: string;
  title: string;
  receiving: boolean;
  permissions: Right[];
};
const session = "/api/desk/session",
  api = "/api/desk/work";
export function Desk() {
  const [me, set] = useState<Profile | null>(),
    [invite, setInvite] = useState("");
  useEffect(() => {
    let alive = true;
    const i =
      new URLSearchParams(location.hash.slice(1)).get("invite") || invite;
    if (i) {
      setInvite(i);
      set(null);
      return;
    }
    async function load() {
      try {
        const data = await call(session);
        if (alive) set(data);
      } catch {
        if (alive) set(null);
      }
    }
    void load();
    const timer = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  if (me === undefined)
    return <p className="p-12 text-center text-sm">Opening support desk…</p>;
  return me ? (
    <SWRConfig key={me.id} value={{ provider: () => new Map() }}>
      <Workspace me={me} />
    </SWRConfig>
  ) : (
    <Login invite={invite} clear={() => setInvite("")} />
  );
}
function Login({ invite, clear }: { invite: string; clear: () => void }) {
  const [challenge, challengeSet] = useState(""),
    [error, show] = useState(""),
    [busy, set] = useState(false),
    [ready, done] = useState(false);
  return (
    <main className="grid min-h-dvh place-items-center bg-[#f2f6fc] px-4 py-10 text-slate-900">
      <div className="w-full max-w-md">
        <div className="mb-7 flex items-center justify-center gap-3 text-xl font-semibold">
          <Headset
            className="rounded-xl bg-blue-600 p-2 text-white"
            size={42}
          />
          CoovantaOS
        </div>
        <form
          key={challenge || invite}
          className={card + " space-y-5 sm:p-8"}
          onSubmit={async (e) => {
            e.preventDefault();
            set(true);
            show("");
            const input = Object.fromEntries(new FormData(e.currentTarget));
            try {
              if (invite) {
                await call(session, { action: "activate", invite, ...input });
                history.replaceState(null, "", "/desk");
                clear();
                done(true);
              } else if (challenge) {
                await call(session, { action: "verify", challenge, ...input });
                location.replace("/");
              } else {
                const r = await call(session, { action: "login", ...input });
                challengeSet(r.challenge);
              }
            } catch (e) {
              show((e as Error).message);
            } finally {
              set(false);
            }
          }}
        >
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-700">
              Support desk
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              {invite
                ? "Set your password"
                : challenge
                  ? "Check your email"
                  : "Staff sign-in"}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {invite
                ? "Use at least 12 characters, including upper and lower case, a number and a symbol."
                : challenge
                  ? "Enter the six-digit code sent to your staff email. It expires in five minutes."
                  : ready
                    ? "Your account is ready. Sign in with your invited email."
                    : "Use your individual staff email and password."}
            </p>
          </div>
          {challenge ? (
            <label className="block text-sm">
              Verification code
              <input
                name="code"
                className={field + " mt-2 tracking-[.35em]"}
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="one-time-code"
                required
              />
            </label>
          ) : (
            <>
              {!invite && (
                <label className="block text-sm">
                  Email address
                  <input
                    required
                    autoComplete="username"
                    type="email"
                    name="email"
                    className={field + " mt-2"}
                  />
                </label>
              )}
              <label className="block text-sm">
                {invite ? "New password" : "Password"}
                <input
                  className={field + " mt-2"}
                  type="password"
                  name="password"
                  autoComplete={invite ? "new-password" : "current-password"}
                  minLength={invite ? 12 : 1}
                  maxLength={72}
                  required
                />
              </label>
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <Button
            className="w-full bg-blue-600 py-5 text-white"
            disabled={busy}
          >
            {busy
              ? "Please wait…"
              : invite
                ? "Set password"
                : challenge
                  ? "Verify and sign in"
                  : "Continue"}
          </Button>
          {challenge && (
            <button
              type="button"
              className="text-sm text-blue-700"
              onClick={() => {
                challengeSet("");
                show("");
              }}
            >
              Back to sign-in
            </button>
          )}
          <p className="flex items-start gap-2 border-t pt-4 text-xs leading-5 text-slate-500">
            <ShieldCheck size={18} className="shrink-0 text-emerald-600" />
            Invitation only. Ask your platform owner for help with access or
            password resets.
          </p>
        </form>
      </div>
    </main>
  );
}
function Workspace({ me }: { me: Profile }) {
  const can = (k: Right) => me.permissions.includes(k);
  const tabs = [
    can("whatsapp") && "WhatsApp",
    can("live") && "Live support",
    (can("support") || can("enquiry")) && "Website messages",
    can("tickets") && "Email & tickets",
    can("lookup") && "Cooperatives",
    can("diagnostics") && "Diagnostics",
  ].filter((s): s is string => !!s);
  const [section, choose] = useState(tabs[0]);
  const { busy, run } = useAction();
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <header className="border-b bg-white">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-wrap items-center justify-between gap-3 py-5">
            <h1 className="flex items-center gap-2 font-semibold">
              <Headset
                size={34}
                className="rounded-lg bg-blue-600 p-1.5 text-white"
              />
              CoovantaOS{" "}
              <span className="font-normal text-slate-500">Support desk</span>
            </h1>
            <div className="flex items-center gap-4">
              <div className="text-sm font-medium">
                {me.name}
                <p className="text-xs font-normal text-slate-500">{me.title}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await call(session, { action: "logout" });
                    location.replace("/");
                  })
                }
              >
                <LogOut size={16} />
                Sign out
              </Button>
            </div>
          </div>
          <nav className="flex flex-wrap gap-1 pb-3">
            {tabs.map((t) => (
              <button
                key={t}
                aria-pressed={section === t}
                className={tab}
                onClick={() => choose(t)}
              >
                {t}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        {section === "WhatsApp" && can("whatsapp") && (
          <WhatsAppInbox
            desk
            canReply={can("wa_reply")}
            canResolve={can("resolve")}
          />
        )}
        {section === "Live support" && can("live") && (
          <LiveSupport
            portal="platform"
            desk
            inbox
            canResolve={can("resolve")}
          />
        )}
        {section === "Website messages" && (
          <Mail
            receiving={me.receiving}
            api={api}
            permissions={me.permissions}
          />
        )}
        {section === "Email & tickets" && can("tickets") && (
          <Tickets api={api} me={me.id} canResolve={can("resolve")} />
        )}
        {(section === "Diagnostics" || section === "Cooperatives") && (
          <Tools key={section} diagnostic={section === "Diagnostics"} />
        )}
      </main>
    </div>
  );
}
