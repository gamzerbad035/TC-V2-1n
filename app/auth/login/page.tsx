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
import { AuthLayout } from "@/components/auth/portal-sign-in";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ResendMemberVerification } from "@/components/auth/resend-member-verification";
import { Eye, EyeOff } from "lucide-react";
import {usePublicMode} from "@/components/landing/public-mode"
export default function LoginPage() {
 const mode=usePublicMode()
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
      title="Administrator sign-in"
      subtitle="Manage your cooperative workspace"
    >
      <form onSubmit={login} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="cooperative-id" className="text-slate-800">
            Cooperative ID
          </Label>
          <Input
            id="cooperative-id"
            autoComplete="username"
            placeholder="COOP12345678"
            required
            maxLength={100}
            readOnly={!!cooperative}
            value={cooperativeId}
            onChange={(e) => setId(e.target.value.toUpperCase())}
            className="h-12 border-slate-200 bg-slate-50 font-mono text-slate-950"
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-slate-800">
              Password
            </Label>
            <Link
              href="/auth/forgot-password"
              className="inline-flex items-center text-sm text-blue-700"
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
              className="h-12 border-slate-200 bg-slate-50 pr-12 text-slate-950"
            />
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => setShow(!show)}
              className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center text-slate-600"
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>
        {pendingRegistration && (
          <Link
            href="/auth/registration-status"
            className="block text-sm text-blue-700 underline"
          >
            View registration and payment status
          </Link>
        )}
        {redirecting && (
          <p
            role="status"
            className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm text-emerald-800"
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
          className="h-12 w-full bg-blue-700 hover:bg-blue-800"
        >
          {redirecting
            ? "Opening dashboard…"
            : busy
              ? "Signing in…"
              : "Sign in"}
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-600">
        {mode==="open"?<>New cooperative?{" "}
        <Link href="/auth/register-org" className="text-blue-700">
          Register here
        </Link></>:<Link href="https://coovantaos.com.ng/auth/track-application" className="text-blue-700">Track your cooperative application</Link>}
      </p>
      <ResendMemberVerification admin />
    </AuthLayout>
  );
}
