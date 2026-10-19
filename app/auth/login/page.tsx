"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ResendMemberVerification } from "@/components/auth/resend-member-verification";
import { Eye, EyeOff, Building2, ShieldCheck } from "lucide-react";
export default function LoginPage() {
  const router = useRouter();
  const [cooperativeId, setId] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function login(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/cooperative-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cooperativeId, password }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to sign in");
      setPassword("");
      router.push(d.redirectTo);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign in");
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
        <p>
          Use the Cooperative ID issued during registration and your primary
          administrator password.
        </p>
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
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button
          disabled={busy}
          className="h-12 w-full bg-indigo-700 hover:bg-indigo-600"
        >
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-5 flex items-center gap-2 text-xs text-slate-400">
        <ShieldCheck className="h-4 w-4" />
        If enabled, your authenticator code is requested next.
      </p>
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
