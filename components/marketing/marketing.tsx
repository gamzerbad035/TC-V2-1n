"use client";
import { PopupCard, actionStyle } from "./popup-card";
import { Contacts } from "./contacts";
import { newsletterImage } from "@/lib/newsletter-image";
import { logoUrl, contact } from "@/lib/email-brand";
import { useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";
import {
  Mail,
  Tag,
  CalendarDays,
  PanelsTopLeft,
  Plus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { types, money, type Campaign } from "@/lib/engagement";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
const api = "/api/super_admin/marketing";
const tabs = [
  "Email marketing",
  "Billing reminders",
  "Discounts",
  "Adverts",
  "Website contacts",
];
const groups: Campaign["kind"][][] = [
  ["newsletter", "update"],
  [],
  ["discount"],
  ["banner", "popup"],
  [],
];
const audiences = {
  all: "All cooperatives",
  basic: "Basic",
  standard: "Standard",
  premium: "Premium",
  trial: "Free trial",
  expired: "Expired plans",
};
const local = (s: string) =>
  new Date(Date.parse(s) + 3600000).toISOString().slice(0, 16);
const wat = (v: string) => (v ? new Date(v + ":00+01:00").toISOString() : "");
const date = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const blank = (kind: Campaign["kind"]): Campaign => ({
  kind,
  title: "",
  body: "",
  audience: kind === "popup" ? "public" : "all",
  starts_at: new Date().toISOString(),
  ends_at: new Date(Date.now() + 7 * 86400000).toISOString(),
  config: {
    unit: "percent",
    value: 10,
    plan: "all",
    purpose: "all",
    code: "",
    cta: "plans",
    ...(kind === "popup"
      ? {
          delay: 2,
          duration: 0,
          frequency: "session" as const,
          placement: "home" as const,
          highlights: [],
        }
      : {}),
  },
});
function audienceName(c: Campaign) {
  if (c.audience === "public")
    return ["newsletter", "update"].includes(c.kind)
      ? "Website subscribers"
      : c.kind === "popup" && c.config.placement === "both"
        ? "Home and contact pages"
        : c.kind === "popup" && c.config.placement === "contact"
          ? "Contact page"
          : "Public homepage";
  if (c.audience === "all" && c.config.includeWebsite)
    return "Website and cooperative subscribers";
  return c.audience === "all" && ["newsletter", "update"].includes(c.kind)
    ? "Cooperative subscribers"
    : audiences[c.audience as keyof typeof audiences];
}
function discount(c: Campaign) {
  return (
    (c.config.unit === "percent"
      ? c.config.value + "%"
      : money(c.config.value * 100)) +
    " off · " +
    (SUBSCRIPTION_PLANS[c.config.plan as SubscriptionPlan]?.name ||
      "All paid plans") +
    " · " +
    (c.config.code || "Automatic")
  );
}
export function Marketing({
  popupsOnly = false,
}: { popupsOnly?: boolean } = {}) {
  const [tab, choose] = useState(popupsOnly ? 3 : 0),
    [busy, wait] = useState(false),
    [draft, edit] = useState<Campaign | null>(null),
    [prompt, ask] = useState<{
      action: string;
      c?: Campaign;
      value?: boolean;
    }>();
  const { data, error, mutate } = useSWR(api, async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw Error();
    return r.json();
  });
  const campaigns: Campaign[] = data?.campaigns || [],
    rows = campaigns.filter((c) =>
      popupsOnly ? c.kind === "popup" : groups[tab].includes(c.kind),
    );
  async function run(action: string, c?: Campaign, value?: boolean) {
    wait(true);
    try {
      const r = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id: c?.id, campaign: c, value }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      if (action === "send" && d.failed)
        toast.warning(
          d.sent +
            " sent · " +
            d.failed +
            " failed. Check delivery history before retrying.",
        );
      else
        toast.success(
          action === "send"
            ? d.sent
              ? d.sent +
                " emails sent. Unsent recipients remain eligible during this window."
              : "No eligible recipients remaining."
            : action === "delete"
              ? "Campaign deleted."
              : action === "test"
                ? "Preview sent to your administrator email."
                : action === "save"
                  ? "Draft saved."
                  : "Changes saved.",
        );
      if (action !== "test") edit(null);
      ask(undefined);
      await mutate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to update.");
    } finally {
      wait(false);
    }
  }
  function patch(p: Partial<Campaign>) {
    if (draft) edit({ ...draft, ...p });
  }
  function option(p: Partial<Campaign["config"]>) {
    if (draft) patch({ config: { ...draft.config, ...p } });
  }
  async function upload(file: File) {
    if (
      file.size > 3 * 1024 * 1024 ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    )
      return toast.error("Choose a PNG, JPG or WebP up to 3 MB.");
    wait(true);
    try {
      const r = await fetch(api + "/image", {
        method: "POST",
        body: file,
        headers: { "Content-Type": file.type },
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      option({ image: d.name, alt: "" });
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Unable to upload this image.",
      );
    } finally {
      wait(false);
    }
  }
  const action = prompt?.action;
  return (
    <section className="space-y-6 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-700">
            Communications
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            {popupsOnly ? "Website popups" : "Email & promotions"}
          </h1>
        </div>
        {tab !== 1 && tab !== 4 && (
          <Button
            disabled={!data}
            onClick={() => edit(blank(popupsOnly ? "popup" : groups[tab][0]))}
          >
            <Plus size={16} />
            Create{" "}
            {popupsOnly ? "popup" : ["campaign", "", "discount", "advert"][tab]}
          </Button>
        )}
      </header>
      {!popupsOnly && (
        <nav className="flex flex-wrap gap-1 border-b">
          {[Mail, CalendarDays, Tag, PanelsTopLeft, Users].map((Icon, i) => (
            <button
              key={i}
              onClick={() => choose(i)}
              aria-pressed={tab === i}
              className="flex items-center gap-2 border-b-2 border-transparent px-3 py-3 text-sm font-medium text-slate-600 hover:bg-blue-50 aria-pressed:border-blue-700 aria-pressed:text-blue-700"
            >
              <Icon size={16} />
              {tabs[i]}
              {i === 4 && data?.enquiries > 0 && (
                <span className="rounded-full bg-blue-100 px-2 text-xs text-blue-800">
                  {data.enquiries}
                </span>
              )}
            </button>
          ))}
        </nav>
      )}
      {error ? (
        <Button onClick={() => mutate()}>
          Could not open campaigns · Retry
        </Button>
      ) : !data ? (
        <p>Opening campaigns…</p>
      ) : (
        <>
          {tab <= 1 &&
            (!data.scheduled ||
              !data.mail ||
              (!data.broadcasts && tab === 0)) && (
              <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                {!data.mail
                  ? "Email delivery is unavailable. Check the email configuration."
                  : tab === 0
                    ? !data.broadcasts
                      ? "Enable email broadcasts in Platform settings."
                      : "Automatic delivery is unavailable. Use Send batch during an active campaign."
                    : "Configure scheduled delivery to send billing reminders."}
              </p>
            )}
          {tab === 4 ? (
            <Contacts
              refresh={() => mutate()}
              compose={() => {
                choose(0);
                edit({ ...blank("newsletter"), audience: "public" });
              }}
            />
          ) : tab === 1 ? (
            <section className="rounded-2xl border bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-lg font-semibold">
                  Subscription reminders · {data.reminders ? "On" : "Off"}
                </h2>
                <Button
                  disabled={busy}
                  onClick={() =>
                    ask({ action: "reminders", value: !data.reminders })
                  }
                >
                  {data.reminders ? "Pause" : "Enable"} reminders
                </Button>
              </div>
              <p className="my-4 text-sm text-slate-600">
                Daily at 8 am WAT for primary administrators. Renewals and
                scheduled changes stop further reminders for the previous term.
              </p>
              {[
                "Free trial · 3 days and 1 day before expiry",
                "Monthly · 7, 3 and 1 day before expiry",
                "Annual · 30, 14, 7, 3 and 1 day before expiry",
                "Expired paid plans · 1, 3 and 7 days after expiry",
              ].map((s) => (
                <p key={s} className="border-t py-4 text-sm">
                  {s}
                </p>
              ))}
              <p className="text-xs text-slate-600">
                Expiry notices and verified payment receipts are separate
                account messages.
              </p>
            </section>
          ) : (
            <>
              {tab === 0 && (
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    ["Website subscribers", data.website],
                    ["Cooperative opt-ins", data.subscribers],
                    ["Open enquiries", data.enquiries],
                  ].map(([label, n]) => (
                    <div className="rounded-xl border bg-white p-4" key={label}>
                      <p className="text-xs text-slate-600">{label}</p>
                      <strong className="mt-2 block text-2xl">{n || 0}</strong>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-sm leading-relaxed text-slate-600">
                {tab === 0
                  ? (data.scheduled
                      ? "Scheduled delivery runs daily around 8 am WAT. "
                      : "") +
                    "Send batch reaches up to 40 recipients at a time. Each issue goes once to each address subscribed by the start time."
                  : tab === 2
                    ? "The largest eligible automatic discount applies. A promotion code replaces automatic pricing. Discounts apply to new quotes only."
                    : "Schedule a message for website visitors or cooperative dashboards. Only one popup appears per page visit. The latest eligible campaign takes priority."}
              </p>
              <div className="divide-y rounded-2xl border bg-white shadow-sm">
                {!rows.length && (
                  <div className="px-5 py-14 text-center">
                    <h2 className="text-lg font-semibold">Nothing scheduled</h2>
                    <p className="mt-2 text-sm text-slate-600">
                      Create a draft to preview it before publishing.
                    </p>
                  </div>
                )}
                {rows.map((c) => {
                  const ended = Date.parse(c.ends_at) <= Date.now(),
                    state = ended
                      ? "Ended"
                      : c.active
                        ? Date.parse(c.starts_at) > Date.now()
                          ? "Scheduled"
                          : "Active"
                        : c.launched
                          ? "Paused"
                          : "Draft";
                  return (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-4 p-5"
                    >
                      <div className="min-w-0 flex-1 basis-72">
                        <div className="flex items-center gap-3 text-xs font-medium">
                          <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-800">
                            {state}
                          </span>
                          {types[c.kind]}
                        </div>
                        <h2 className="my-2 break-words font-semibold">
                          {c.title}
                        </h2>
                        <p className="text-sm text-slate-600">
                          {tab === 2
                            ? discount(c) + " · " + c.redeemed + " redeemed"
                            : audienceName(c)}
                          {tab === 0 &&
                            " · " + c.sent + " sent · " + c.failed + " failed"}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                          {date(c.starts_at)} – {date(c.ends_at)} WAT
                          {c.kind === "popup" && (
                            <span className="block mt-1">
                              {c.config.delay
                                ? "Opens after " + c.config.delay + "s"
                                : "Opens immediately"}{" "}
                              ·{" "}
                              {c.config.duration
                                ? "Closes after " + c.config.duration + "s"
                                : "Manual close"}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            edit({
                              ...c,
                              config: {
                                ...blank(c.kind).config,
                                ...c.config,
                                ...(c.kind === "popup"
                                  ? {
                                      frequency: c.config.frequency ?? "once",
                                      delay: c.config.delay ?? 0,
                                    }
                                  : {}),
                              },
                            })
                          }
                        >
                          {c.launched ? "View" : "Edit"}
                        </Button>
                        {c.kind === "popup" && c.launched && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              edit({
                                ...blank("popup"),
                                title: c.title,
                                body: c.body,
                                audience: c.audience,
                                config: {
                                  ...blank("popup").config,
                                  ...c.config,
                                  frequency: c.config.frequency ?? "once",
                                  delay: c.config.delay ?? 0,
                                },
                              })
                            }
                          >
                            Duplicate
                          </Button>
                        )}
                        {tab === 0 && state === "Active" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => ask({ action: "send", c })}
                          >
                            Send batch
                          </Button>
                        )}
                        {(!c.launched || tab === 0) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => ask({ action: "delete", c })}
                          >
                            Delete
                          </Button>
                        )}
                        {!ended && (
                          <Button
                            size="sm"
                            onClick={() =>
                              ask({
                                action: c.active ? "pause" : "activate",
                                c,
                              })
                            }
                          >
                            {c.active
                              ? "Pause"
                              : c.launched
                                ? "Resume"
                                : "Activate"}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
      <Dialog open={!!draft} onOpenChange={(v) => !v && !busy && edit(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          {draft && (
            <>
              <DialogTitle>
                {draft.launched
                  ? "Campaign details"
                  : draft.id
                    ? "Edit draft"
                    : "Create draft"}
              </DialogTitle>
              <DialogDescription>
                {draft.launched
                  ? "Published details are preserved for your records."
                  : "Save a draft, then activate it separately."}
              </DialogDescription>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run("save", draft);
                }}
              >
                <fieldset
                  disabled={busy || draft.launched}
                  className="grid min-w-0 gap-4 text-sm sm:grid-cols-2 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1.5 [&_input]:min-w-0 [&_input]:rounded-lg [&_input]:border [&_input]:p-2 [&_select]:min-w-0 [&_select]:rounded-lg [&_select]:border [&_select]:bg-white [&_select]:p-2"
                >
                  <label>
                    Format
                    <select
                      disabled={popupsOnly}
                      value={draft.kind}
                      onChange={(e) =>
                        patch({ kind: e.target.value as Campaign["kind"] })
                      }
                    >
                      {groups[tab].map((k) => (
                        <option key={k} value={k}>
                          {types[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {tab !== 2 ? (
                    <label>
                      Audience
                      <select
                        value={
                          draft.config.includeWebsite
                            ? "combined"
                            : draft.audience
                        }
                        onChange={(e) =>
                          patch({
                            audience:
                              e.target.value === "combined"
                                ? "all"
                                : e.target.value,
                            config: {
                              ...draft.config,
                              includeWebsite: e.target.value === "combined",
                            },
                          })
                        }
                      >
                        {tab === 0 && (
                          <>
                            <option value="public">Website subscribers</option>
                            <option value="combined">
                              Website and cooperative subscribers
                            </option>
                          </>
                        )}
                        {tab === 3 && (
                          <option value="public">
                            {draft.kind === "popup"
                              ? "Public website"
                              : "Public homepage"}
                          </option>
                        )}
                        {Object.entries(audiences).map(([v, n]) => (
                          <option key={v} value={v}>
                            {tab === 0 && v === "all"
                              ? "Cooperative subscribers"
                              : n}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label>
                      Plan
                      <select
                        value={draft.config.plan}
                        onChange={(e) => option({ plan: e.target.value })}
                      >
                        <option value="all">All paid plans</option>
                        {Object.entries(SUBSCRIPTION_PLANS)
                          .filter(([p]) => p !== "trial")
                          .map(([k, p]) => (
                            <option key={k} value={k}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  <label className="sm:col-span-2">
                    {tab === 0 ? "Subject" : "Title"}
                    <input
                      required
                      value={draft.title}
                      maxLength={120}
                      onChange={(e) => patch({ title: e.target.value })}
                    />
                  </label>
                  {tab === 2 ? (
                    <>
                      <label>
                        Discount type
                        <select
                          value={draft.config.unit}
                          onChange={(e) =>
                            option({
                              unit: e.target.value as "percent" | "naira",
                            })
                          }
                        >
                          <option value="percent">Percentage</option>
                          <option value="naira">Fixed amount in naira</option>
                        </select>
                      </label>
                      <label>
                        Amount
                        <input
                          required
                          type="number"
                          min={1}
                          max={draft.config.unit === "percent" ? 99 : undefined}
                          value={draft.config.value || ""}
                          onChange={(e) =>
                            option({ value: Number(e.target.value) })
                          }
                        />
                      </label>
                      <label>
                        Apply to
                        <select
                          value={draft.config.purpose}
                          onChange={(e) => option({ purpose: e.target.value })}
                        >
                          <option value="all">All checkouts</option>
                          <option value="registration">
                            New registrations
                          </option>
                          <option value="subscription">
                            Existing cooperatives
                          </option>
                        </select>
                      </label>
                      <label>
                        Code (optional)
                        <input
                          placeholder="Leave blank for automatic"
                          maxLength={24}
                          value={draft.config.code}
                          onChange={(e) =>
                            option({ code: e.target.value.toUpperCase() })
                          }
                        />
                      </label>
                    </>
                  ) : (
                    <label className="sm:col-span-2">
                      Message
                      <textarea
                        required
                        maxLength={tab === 0 ? 5000 : 420}
                        rows={4}
                        className="rounded-lg border p-3"
                        value={draft.body}
                        onChange={(e) => patch({ body: e.target.value })}
                      />
                    </label>
                  )}
                  {(tab === 0 || draft.kind === "popup") && (
                    <div className="space-y-3 rounded-xl border border-dashed bg-slate-50 p-4 sm:col-span-2">
                      {!draft.launched && (
                        <label>
                          {draft.kind === "popup"
                            ? "Popup image (optional)"
                            : "Newsletter image (optional)"}
                          <span className="text-xs leading-5 text-slate-500">
                            JPG, PNG or WebP up to 3 MB. Upload only artwork
                            suitable for public sharing.
                          </span>
                          <input
                            type="file"
                            className="max-w-full bg-white file:mr-3 file:text-blue-700"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (file) upload(file);
                            }}
                          />
                        </label>
                      )}
                      {draft.config.image && (
                        <>
                          <label>
                            Image description
                            <input
                              required
                              maxLength={180}
                              className="bg-white"
                              value={draft.config.alt || ""}
                              placeholder="Describe the image for readers who cannot see it"
                              onChange={(e) => option({ alt: e.target.value })}
                            />
                          </label>
                          {!draft.launched && (
                            <Button
                              variant="outline"
                              size="sm"
                              type="button"
                              onClick={() => option({ image: "", alt: "" })}
                            >
                              Remove image
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {draft.kind === "popup" && (
                    <>
                      <div className="grid gap-2 sm:col-span-2">
                        <p className="font-medium">
                          Feature highlights{" "}
                          <span className="text-xs font-normal text-slate-500">
                            Optional · up to three
                          </span>
                        </p>
                        {[0, 1, 2].map((i) => (
                          <input
                            key={i}
                            aria-label={"Highlight " + (i + 1)}
                            placeholder={"Highlight " + (i + 1)}
                            maxLength={80}
                            value={draft.config.highlights?.[i] || ""}
                            onChange={(e) =>
                              option({
                                highlights: [0, 1, 2].map((j) =>
                                  j === i
                                    ? e.target.value
                                    : draft.config.highlights?.[j] || "",
                                ),
                              })
                            }
                          />
                        ))}
                      </div>
                      {draft.audience === "public" && (
                        <label>
                          Show on
                          <select
                            value={draft.config.placement || "home"}
                            onChange={(e) =>
                              option({
                                placement: e.target
                                  .value as Campaign["config"]["placement"],
                              })
                            }
                          >
                            <option value="home">Homepage</option>
                            <option value="contact">Contact page</option>
                            <option value="both">
                              Homepage and contact page
                            </option>
                          </select>
                        </label>
                      )}
                      <label>
                        Show frequency
                        <select
                          value={draft.config.frequency || "once"}
                          onChange={(e) =>
                            option({
                              frequency: e.target
                                .value as Campaign["config"]["frequency"],
                            })
                          }
                        >
                          <option value="once">Once per browser</option>
                          <option value="session">Once per tab session</option>
                          <option value="daily">Once every 24 hours</option>
                          <option value="page">Every page visit</option>
                        </select>
                      </label>
                      <label>
                        Delay after page load (seconds)
                        <input
                          type="number"
                          min={0}
                          max={120}
                          step={1}
                          required
                          value={draft.config.delay ?? 0}
                          onChange={(e) =>
                            option({ delay: e.target.valueAsNumber })
                          }
                        />
                        <span className="text-xs text-slate-500">
                          0 opens immediately · up to 120 seconds
                        </span>
                      </label>
                      <label>
                        Auto-close (seconds)
                        <input
                          type="number"
                          min={0}
                          max={300}
                          step={1}
                          required
                          value={draft.config.duration ?? 0}
                          onChange={(e) =>
                            option({ duration: e.target.valueAsNumber })
                          }
                        />
                        <span className="text-xs text-slate-500">
                          0 keeps it open · otherwise 5–300 seconds
                        </span>
                      </label>
                    </>
                  )}
                  {tab === 3 && (
                    <label className="sm:col-span-2">
                      Action
                      <select
                        value={draft.config.cta}
                        onChange={(e) => option({ cta: e.target.value })}
                      >
                        <option value="plans">View plans</option>
                        <option value="contact">Contact us</option>
                        <option value="none">No button</option>
                      </select>
                    </label>
                  )}
                  {(["starts_at", "ends_at"] as const).map((f) => (
                    <label key={f}>
                      {f === "starts_at" ? "Starts" : "Ends"} (WAT)
                      <input
                        required
                        type="datetime-local"
                        value={draft[f] ? local(draft[f]) : ""}
                        onChange={(e) => patch({ [f]: wat(e.target.value) })}
                      />
                    </label>
                  ))}
                  <div className="min-w-0 break-words rounded-xl border bg-blue-50 p-5 sm:col-span-2">
                    <p className="mb-3 text-xs font-medium uppercase tracking-widest text-blue-800">
                      Preview · CoovantaOS
                    </p>
                    {draft.kind === "popup" ? (
                      <div className="mx-auto max-w-md overflow-hidden rounded-2xl shadow-sm">
                        <PopupCard
                          options={draft.config}
                          title={draft.title || "Your title"}
                          message={draft.body || "Your message"}
                          action={
                            draft.config.cta !== "none" && (
                              <span className={actionStyle}>
                                {draft.config.cta === "contact"
                                  ? "Contact us"
                                  : "View plans"}
                              </span>
                            )
                          }
                        />
                      </div>
                    ) : (
                      <>
                        {tab === 0 && (
                          <img
                            className="mb-4 w-36 rounded bg-white"
                            src={logoUrl}
                            alt="CoovantaOS"
                          />
                        )}
                        <strong>{draft.title || "Your title"}</strong>
                        {tab === 0 && draft.config.image && (
                          <img
                            className="mt-3 w-full rounded-lg"
                            src={newsletterImage(draft.config.image)}
                            alt={draft.config.alt || "Newsletter preview"}
                          />
                        )}
                        <p className="mt-2 whitespace-pre-wrap leading-relaxed">
                          {tab === 2
                            ? discount(draft)
                            : draft.body || "Your message"}
                        </p>
                        {tab === 0 && (
                          <small className="mt-3 block">
                            {contact} · Unsubscribe
                          </small>
                        )}
                      </>
                    )}
                  </div>
                  {!draft.launched && (
                    <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
                      {tab === 0 && (
                        <Button
                          variant="outline"
                          type="button"
                          onClick={() => run("test", draft)}
                        >
                          Send preview to me
                        </Button>
                      )}
                      <Button type="submit">Save draft</Button>
                    </div>
                  )}
                </fieldset>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!prompt} onOpenChange={(v) => !v && ask(undefined)}>
        <DialogContent>
          <DialogTitle>
            {action === "activate"
              ? "Activate campaign?"
              : action === "delete"
                ? "Delete campaign?"
                : action === "send"
                  ? "Send this batch?"
                  : action === "pause"
                    ? "Pause campaign?"
                    : prompt?.value
                      ? "Enable automatic reminders?"
                      : "Pause automatic reminders?"}
          </DialogTitle>
          <DialogDescription>
            {prompt?.c?.title ||
              "This changes reminder delivery for all eligible cooperatives."}{" "}
            {action === "activate" && prompt?.c?.kind === "popup" && (
              <span className="block mt-2">
                {audienceName(prompt.c)} · {date(prompt.c.starts_at)} –{" "}
                {date(prompt.c.ends_at)} WAT
              </span>
            )}
            {action === "delete" &&
              " This removes the campaign and stops future delivery. Messages already sent or in progress cannot be recalled."}
            {action === "send" &&
              prompt?.c &&
              " Send up to 40 emails now to " +
                audienceName(prompt.c).toLowerCase() +
                " who have not received this issue."}
            {action === "activate" &&
              tab === 0 &&
              prompt?.c &&
              " Audience · " +
                audienceName(prompt.c) +
                ". " +
                (data.scheduled
                  ? "Delivery begins during the scheduled window."
                  : "Use Send batch to deliver this issue.")}
          </DialogDescription>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => ask(undefined)}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              variant={action === "delete" ? "destructive" : "default"}
              onClick={() =>
                prompt && run(prompt.action, prompt.c, prompt.value)
              }
            >
              {busy
                ? "Working…"
                : action === "delete"
                  ? "Delete campaign"
                  : action === "send"
                    ? "Send batch"
                    : "Confirm"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
