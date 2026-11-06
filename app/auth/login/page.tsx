"use client";
import { authRequest, authRequestMessage } from "@/lib/auth-request";
import {
  useCooperativePortal,
  usePortalHref,
} from "@/components/auth/portal-host";
import { useTurnstile } from "@/components/auth/turnstile";
import { queueAuthNotice } from "@/lib/auth-feedback";
import {
  requestSignInLocation,
  clearSignInLocation,
} from "@/lib/request-sign-in-location";
import { useEffect, useState, type FormEvent } from "react";
import Link from "@/components/shared/portal-link";
import { useRouter } from "next/navigation";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ResendMemberVerification } from "@/components/auth/resend-member-verification";
import { Eye, EyeOff, Building2 } from "lucide-react";
export default function LoginPage() {
  const bot = useTurnstile("login");
  const router = useRouter();
  const portalHref = usePortalHref();
  const cooperative = useCooperativePortal();
  useEffect(() => {
    if (cooperative) setId(cooperative.cooperativeId);
  }, [cooperative]);
  const [cooperativeId, setId] = useState(cooperative?.cooperativeId || "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState("");
  const [pendingRegistration, setPendingRegistration] = useState(false);
  async function login(e: FormEvent) {
    e.preventDefault();
    if (busy || redirecting) return;
    setBusy(true);
    setError("");
    try {
      const signInLocation = await requestSignInLocation();
      const r = await authRequest("/api/auth/cooperative-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turnstileToken: bot.token,
          cooperativeId,
          password,
          signInLocation,
        }),
      });
      const d = await r.json();
      bot.reset();
      if (!r.ok) {
        setPendingRegistration(d.code === "APPLICATION_PENDING");
        throw Error(d.error || "Unable to sign in");
      }
      setPassword("");
      if (
        ![
          "/auth/mfa",
          "/auth/cooperative",
          "/auth/cooperative/subscription",
        ].includes(d.redirectTo)
      )
        throw Error("Unable to open your account. Please retry.");
      if (d.redirectTo !== "/auth/mfa") {
        clearSignInLocation();
        queueAuthNotice("signed_in", d.redirectTo);
        setRedirecting(true);
      }
      router.push(portalHref(d.redirectTo));
      router.refresh();
    } catch (e) {
      bot.reset();
      setError(authRequestMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthLayout
      title="Cooperative sign in"
      subtitle="Manage your cooperative with confidence"
    >
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
        <Building2 className="mt-0.5 h-5 w-5 shrink-0" />
        <p>Sign in securely with your Cooperative ID and password.</p>
      </div>
      <form onSubmit={login} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="cooperative-id" className="text-slate-200">
            Cooperative ID
          </Label>
          <Input
            id="cooperative-id"
            autoComplete="username"
            placeholder="COOP12345678"
            required
            maxLength={100}
            value={cooperativeId}
            onChange={(e) => setId(e.target.value.toUpperCase())}
            className="h-12 border-white/15 bg-white/5 font-mono text-white"
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-slate-200">
              Password
            </Label>
            <Link
              href="/auth/forgot-password"
              className="text-sm text-indigo-300"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              autoComplete="current-password"
              type={show ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 border-white/15 bg-white/5 pr-12 text-white"
            />
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => setShow(!show)}
              className="absolute right-3 top-3 text-slate-400"
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>
        {pendingRegistration && (
          <Link
            href="/auth/registration-status"
            className="block text-sm text-indigo-200 underline"
          >
            View registration and payment status
          </Link>
        )}
        {redirecting && (
          <p
            role="status"
            className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm text-emerald-200"
          >
            Signed in successfully. Opening your dashboard…
          </p>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {bot.field}
        <Button
          type="submit"
          disabled={busy || redirecting || !bot.ready}
          className="h-12 w-full bg-indigo-700 hover:bg-indigo-600"
        >
          {redirecting
            ? "Opening dashboard…"
            : busy
              ? "Signing in…"
              : "Sign in"}
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-slate-400">
        New cooperative?{" "}
        <Link href="/auth/register-org" className="text-indigo-300">
          Register here
        </Link>
      </p>
      <ResendMemberVerification admin />
    </AuthLayout>
  );
}
