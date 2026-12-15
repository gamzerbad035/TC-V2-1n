"use client";
import { SectionLoading } from "@/components/shared/page-loading";
import { useEffect, useState } from "react";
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
  platform_name: string;
  support_email: string;
  email_broadcasts_enabled: boolean;
  member_broadcasts_enabled: boolean;
  maintenance_notice: string;
};
export function PlatformSettings() {
  const [settings, setSettings] = useState<Settings | null>(null),
    [integrations, setIntegrations] = useState<Record<string, boolean>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  async function load() {
    try {
      const r = await fetch("/api/super_admin/console-settings", {
        cache: "no-store",
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setSettings(data.settings);
      setIntegrations(data.integrations);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load settings");
    }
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
    setBusy(true);
    try {
      const r = await fetch("/api/super_admin/console-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setSaved(true);
      toast.success("Platform settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to save settings");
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
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <form onSubmit={save} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Settings2 className="h-5 w-5 text-indigo-600" />
              Identity & support
            </CardTitle>
            <CardDescription>
              Used in platform broadcast emails.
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
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Mail className="h-5 w-5 text-indigo-600" />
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
                  type="checkbox"
                  checked={settings[c.key]}
                  onChange={(e) => change(c.key, e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-indigo-600"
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
            <p className="text-xs text-slate-400">
              Include dates and timezone. Clear the notice when the work is
              complete.
            </p>
          </CardContent>
        </Card>
        <div className="flex items-center justify-between rounded-xl border bg-white p-4">
          <p aria-live="polite" className="text-xs text-slate-500">
            {saved ? "All changes saved." : "Changes take effect after saving."}
          </p>
          <Button type="submit" disabled={busy}>
            <Save className="mr-2 h-4 w-4" />
            {busy ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
      <aside className="space-y-6">
        <Card className="border-indigo-100 bg-indigo-50/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              Security baseline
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
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-indigo-500" />
                {t}
              </p>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plug className="h-5 w-5" />
              Environment integrations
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
      </aside>
    </div>
  );
}
