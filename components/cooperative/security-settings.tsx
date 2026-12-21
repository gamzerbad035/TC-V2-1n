"use client";
import { useEffect, useState } from "react";
import { totpEnrollment } from "@/lib/totp-enrollment";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck } from "lucide-react";
export function CooperativeSecuritySettings({
  audience = "owner",
}: {
  audience?: "owner" | "staff";
}) {
  const [factor, setFactor] = useState<string | null>(null),
    [pending, setPending] = useState<{
      id: string;
      qr: string;
      secret: string;
    } | null>(null);
  const [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [message, setMessage] = useState("");
  async function load() {
    const { data, error } = await createClient().auth.mfa.listFactors();
    if (error) throw error;
    setFactor(data.totp.find((f) => f.status === "verified")?.id || null);
    setLoaded(true);
  }
  useEffect(() => {
    load().catch(() =>
      setMessage(
        "Security settings could not be loaded. Refresh before making changes.",
      ),
    );
  }, []);
  async function action(kind: "start" | "verify" | "disable" | "cancel") {
    setBusy(true);
    setMessage("");
    try {
      const s = createClient();
      if (kind === "start") {
        const { data: f, error: e } = await s.auth.mfa.listFactors();
        if (e) throw e;
        for (const old of f.all.filter(
          (f) => f.factor_type === "totp" && f.status === "unverified",
        )) {
          const { error } = await s.auth.mfa.unenroll({ factorId: old.id });
          if (error) throw error;
        }
        const { data, error } = await s.auth.mfa.enroll(
          totpEnrollment(
            audience === "staff"
              ? "CoovantaOS staff account"
              : "CoovantaOS cooperative administrator",
          ),
        );
        if (error) throw error;
        setPending({
          id: data.id,
          qr: data.totp.qr_code,
          secret: data.totp.secret,
        });
      } else if (kind === "cancel") {
        if (pending) {
          const { error } = await s.auth.mfa.unenroll({ factorId: pending.id });
          if (error) throw error;
        }
        setPending(null);
        setCode("");
      } else {
        const id = kind === "disable" ? factor : pending?.id;
        if (!id) throw Error("Refresh and try again");
        const { error } = await s.auth.mfa.challengeAndVerify({
          factorId: id,
          code,
        });
        if (error)
          throw Error(
            "Invalid or expired code. Check your device time and try the next code.",
          );
        if (kind === "disable") {
          const { error } = await s.auth.mfa.unenroll({ factorId: id });
          if (error) throw error;
          await s.auth.refreshSession();
        }
        setPending(null);
        setCode("");
        await load();
        setMessage(
          kind === "disable"
            ? "Two-factor authentication disabled."
            : "Two-factor authentication enabled. You will need your authenticator at your next sign in.",
        );
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Security change failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Sign-in security
          </CardTitle>
          <Badge variant={factor ? "default" : "secondary"}>
            {loaded ? (factor ? "2FA enabled" : "2FA off") : "Loading…"}
          </Badge>
        </div>
        <CardDescription>
          Protect your{" "}
          {audience === "staff"
            ? "staff account"
            : "primary administrator login"}{" "}
          with an authenticator app.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-slate-600">
          Two-factor authentication applies to your own account. Keep your
          authenticator available; recovery requires support and identity
          verification.
        </p>
        {pending && (
          <div className="space-y-3 rounded-xl border p-4">
            <p className="text-sm">
              Scan this code in your authenticator, then enter the current code
              to finish enabling 2FA.
            </p>
            <img
              src={pending.qr}
              alt="Authenticator setup QR code"
              className="h-48 w-48 bg-white"
            />
            <details className="text-sm">
              <summary>Cannot scan? Show setup key</summary>
              <code className="mt-2 block break-all">{pending.secret}</code>
            </details>
          </div>
        )}
        {(factor || pending) && (
          <div className="max-w-xs space-y-2">
            <Label htmlFor="security-code">Current authenticator code</Label>
            <Input
              id="security-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              maxLength={6}
            />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {!factor && !pending && (
            <Button
              type="button"
              disabled={busy || !loaded}
              onClick={() => action("start")}
            >
              Set up two-factor authentication
            </Button>
          )}
          {pending && (
            <>
              <Button
                type="button"
                disabled={busy || code.length !== 6}
                onClick={() => action("verify")}
              >
                Verify and enable
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => action("cancel")}
              >
                Cancel setup
              </Button>
            </>
          )}
          {factor && (
            <Button
              type="button"
              variant="outline"
              disabled={busy || code.length !== 6}
              onClick={() => action("disable")}
            >
              Verify code and disable 2FA
            </Button>
          )}
        </div>
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
