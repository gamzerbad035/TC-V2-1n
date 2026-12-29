"use client";
import { SectionLoading } from "@/components/shared/page-loading";
import { useEffect, useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Users, Megaphone, RotateCcw } from "lucide-react";
import {
  ShieldCheck,
  Mail,
  Settings2,
  Plug,
  Save,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
type Settings = {
  countdown_enabled:boolean;
  maintenance_enabled:boolean;
  platform_name: string;
  support_email: string;
  email_broadcasts_enabled: boolean;
  member_broadcasts_enabled: boolean;
  maintenance_notice: string;
};
export function PlatformSettings({ administrators }: { administrators?: ReactNode }) {
  const [original, setOriginal] = useState<Settings | null>(null);
  const [revision, setRevision] = useState("");
  const [problem, setProblem] = useState("");
  const [conflict, setConflict] = useState(false);
  const [tab,select] = useState("general");
  const labels:Record<keyof Settings,string> = {
    platform_name:"Platform name",support_email:"Support email",
    countdown_enabled:"Launch countdown", maintenance_enabled:"Website maintenance",
    email_broadcasts_enabled:"Platform email broadcasts",
    member_broadcasts_enabled:"Member announcements", maintenance_notice:"Dashboard notice",
  };

  const [settings, setSettings] = useState<Settings | null>(null),
    [integrations, setIntegrations] = useState<Record<string, boolean>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  const changed = (Object.keys(labels) as (keyof Settings)[]).filter(k=>settings?.[k]!==original?.[k]);
  async function load() {
    setBusy(true);
    try {
      const r = await fetch("/api/super_admin/console-settings", {
        cache: "no-store",
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setSettings(data.settings);
      setOriginal(data.settings);
      setProblem("");setConflict(false);setRevision(data.revision);setSaved(false);
      setIntegrations(data.integrations);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load settings");
    } finally { setBusy(false); }
  }
  useEffect(() => {
    void load();
  }, []);
  function change<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((s) => (s ? { ...s, [key]: value } : s));
    setSaved(false);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if(busy || conflict || !changed.length) return;
    if(!settings?.platform_name.trim() || !settings.support_email.trim()) {
      select("general");setProblem("Enter the platform name and support email.");return;
    }
    setProblem("");
    setBusy(true);
    try {
      const r = await fetch("/api/super_admin/console-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-settings-revision":revision },
        body: JSON.stringify(settings),
      });
      const data = await r.json();
      if (!r.ok) { setConflict(r.status===409);throw Error(data.error); }
      setOriginal(data.settings);setSettings(data.settings);setRevision(data.revision);
      setSaved(true);
      toast.success("Platform settings saved");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Unable to save settings");
    } finally {
      setBusy(false);
    }
  }
  if (error)
    return (
      <div
        role="alert"
        className="rounded-xl border bg-white p-6 text-sm text-red-700"
      >
        {error}
        <Button variant="ghost" onClick={load}>
          Retry
        </Button>
      </div>
    );
  if (!settings)
    return (
      <SectionLoading label="Loading platform configuration" />
    );
  return (
    <Tabs value={tab} onValueChange={select} className="min-w-0 gap-5">
      <TabsList aria-label="Platform settings" className="grid h-auto w-full grid-cols-2 rounded-xl border bg-white p-1 sm:grid-cols-4">
        {([["general","General",Settings2],["notices","Communications",Megaphone],
          ["access","Administrators",Users],["security","Security",ShieldCheck]] as const).map(([id,title,Icon])=>(
          <TabsTrigger key={id} value={id} className="h-11 min-w-0 text-xs data-[state=active]:bg-blue-50 data-[state=active]:text-blue-800 data-[state=active]:shadow-none sm:text-sm">
            <Icon className="hidden xl:inline-block"/>{title}
          </TabsTrigger>))}
      </TabsList>
      <form noValidate onSubmit={save} className="space-y-5" hidden={tab!=="general"&&tab!=="notices"}>
        <fieldset disabled={busy} className="min-w-0">
        <TabsContent value="general" forceMount className="space-y-5 data-[state=inactive]:hidden">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Settings2 className="h-5 w-5 text-blue-600" />
              Platform identity
            </CardTitle>
            <CardDescription>
              These details appear in broadcast emails to cooperatives.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="platform-name">Platform name</Label>
              <Input
                id="platform-name"
                required
                maxLength={80}
                value={settings.platform_name}
                onChange={(e) => change("platform_name", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="support-email">Support email</Label>
              <Input
                id="support-email"
                required
                type="email"
                value={settings.support_email}
                onChange={(e) => change("support_email", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
        <section className="space-y-4 rounded-2xl border bg-white p-6">
          <div>
            <h2 className="font-semibold">Public website</h2>
            <p className="mt-1 text-sm text-slate-600">Saving changes affects production. Sign-in, application tracking, existing accounts and payment confirmations stay available.</p>
          </div>
          {(["countdown_enabled","maintenance_enabled"] as const).map(key=>(
            <label key={key} className="flex cursor-pointer items-center justify-between gap-5 border-t pt-4 text-sm">
              <span><span className="block font-medium">{labels[key]}</span>
                <span className="mt-1 block text-slate-600">{key==="countdown_enabled"
                  ? "Show the countdown and pause new registrations until 10 January 2027 at 11 pm Lagos time. Turn off to open earlier."
                  : "Show a maintenance message on the homepage and pause new registrations. This takes priority over the countdown."}</span>
              </span>
              <input type="checkbox" role="switch" aria-label={labels[key]} className="h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-300 p-1 before:block before:size-4 before:rounded-full before:bg-white checked:bg-blue-700 checked:before:translate-x-5" checked={settings[key]} disabled={busy||conflict} onChange={e=>change(key,e.target.checked)}/>
            </label>
          ))}
        </section>
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="font-semibold">Cooperative permissions</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">These safeguards apply to every cooperative.</p>
          <div className="mt-5 grid gap-5 text-sm md:grid-cols-2">
            <div><h3 className="flex items-center gap-2 font-medium"><ShieldCheck className="size-4 text-blue-700"/>Administrative review</h3>
              <p className="mt-2 leading-6 text-slate-600">Registered details, portal addresses and platform-managed payment connections require administrative action.</p>
            </div>
            <div><h3 className="flex items-center gap-2 font-medium"><Users className="size-4 text-blue-700"/>Cooperative owners</h3>
              <p className="mt-2 leading-6 text-slate-600">Owners can update notification contacts, configure eligible loan policies and manage their own payment setup. Plan changes use verified checkout.</p>
            </div>
          </div>
        </section>
        </TabsContent>
        <TabsContent value="notices" forceMount className="grid items-start gap-5 data-[state=inactive]:hidden xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Mail className="h-5 w-5 text-blue-600" />
              Communication controls
            </CardTitle>
            <CardDescription>
              Availability for new broadcasts. Existing member notices stay
              visible until expiry or withdrawal.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {[
              {
                key: "email_broadcasts_enabled" as const,
                label: "Platform email broadcasts",
                hint: "Allow platform administrators to queue and submit email notices to cooperative contacts.",
              },
              {
                key: "member_broadcasts_enabled" as const,
                label: "Cooperative member announcements",
                hint: "Allow eligible Standard and Premium cooperatives to publish dashboard announcements.",
              },
            ].map((c) => (
              <label
                key={c.key}
                className="flex items-start justify-between gap-5 rounded-lg border p-4"
              >
                <span>
                  <span className="text-sm font-medium">{c.label}</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-500">
                    {c.hint}
                  </span>
                </span>
                <input
                  type="checkbox" role="switch"
                  checked={settings[c.key]}
                  onChange={(e) => change(c.key, e.target.checked)}
                  className="mt-1 h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-300 p-0.5 transition-colors before:block before:size-4 before:rounded-full before:bg-white before:transition-transform checked:bg-blue-700 checked:before:translate-x-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                />
              </label>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Service notice banner</CardTitle>
            <CardDescription>
              Displayed on cooperative administrator dashboards. This notice
              does not block access.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Label htmlFor="maintenance-notice">Current notice</Label>
            <Textarea
              id="maintenance-notice"
              rows={4}
              maxLength={1000}
              value={settings.maintenance_notice}
              onChange={(e) => change("maintenance_notice", e.target.value)}
              placeholder="Leave blank to hide the banner."
            />
            <p className="text-right text-xs text-slate-500">{settings.maintenance_notice.length} / 1,000</p>
            {settings.maintenance_notice.trim()&&<div className="whitespace-pre-wrap rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-950 [overflow-wrap:anywhere]">
              <strong className="mb-2 block text-xs">Dashboard preview</strong>{settings.maintenance_notice}
            </div>}
            <p className="text-xs text-slate-600">
              Include dates and timezone. Clear the notice when the work is
              complete.
            </p>
          </CardContent>
        </Card>
        </TabsContent>
        </fieldset>
        {problem&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {problem} {conflict&&<Button type="button" variant="outline" disabled={busy} onClick={load}>Discard edits and reload</Button>}
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-4">
          <p aria-live="polite" className="min-w-0 flex-1 basis-56 text-sm text-slate-600">
            {changed.length ? "Unsaved changes · "+changed.map(k=>labels[k]).join(", ") : saved?"All changes saved.":"No pending changes."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={busy||!changed.length||conflict} onClick={()=>{setSettings(original);setProblem("");setSaved(false)}}>
              <RotateCcw size={15}/> Discard
            </Button>
            <Button type="submit" disabled={busy||!changed.length||conflict}>
              <Save size={15}/>{busy?"Saving…":"Save changes"}
            </Button>
          </div>
        </div>
      </form>
      <TabsContent value="access">{administrators}</TabsContent>
      <TabsContent value="security" className="grid items-start gap-5 lg:grid-cols-2">
        <Card className="border-blue-100 bg-blue-50/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-blue-600" />
              Sign-in protection
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {[
              "Authenticator MFA is required for platform administrators.",
              "Platform sessions expire after eight hours.",
              "Member passwords require at least eight characters with uppercase, lowercase, number and symbol.",
              "Access and configuration events are recorded in the activity log.",
            ].map((t) => (
              <p
                key={t}
                className="flex gap-2 text-xs leading-6 text-slate-600"
              >
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-blue-500" />
                {t}
              </p>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plug className="h-5 w-5" />
              Service connections
            </CardTitle>
            <CardDescription>
              Configuration presence for this deployment. Credentials stay on
              the server.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {Object.entries(integrations).map(([name, ready]) => (
              <div
                key={name}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span className="capitalize">{name}</span>
                <span
                  className={`flex items-center gap-1.5 text-xs ${ready ? "text-emerald-700" : "text-amber-700"}`}
                >
                  {ready ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5" />
                  )}
                  {ready ? "Configured" : "Not configured"}
                </span>
              </div>
            ))}
            <p className="border-t pt-3 text-xs leading-5 text-slate-500">
              Sender domain verification, provider account limits and payment
              connectivity must be checked with each provider.
            </p>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
