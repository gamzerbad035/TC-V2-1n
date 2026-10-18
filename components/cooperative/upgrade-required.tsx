import Link from "next/link";
import { Lock, CheckCircle2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
export function UpgradeRequired({ feature }: { feature: string }) {
  return (
    <section className="mx-auto max-w-xl rounded-2xl border bg-white p-8 text-center sm:p-12">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
        <Lock className="h-6 w-6" />
      </span>
      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-teal-700">
        Available with Standard & Premium
      </p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">
        Upgrade to use {feature}
      </h1>
      <p className="mt-3 text-sm leading-7 text-slate-500">
        Your current plan includes core cooperative tools. A higher plan unlocks
        this feature for your team.
      </p>
      <p className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
        <CheckCircle2 className="h-4 w-4 text-teal-600" />
        Your existing data stays with your cooperative.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Button variant="outline" asChild>
          <Link href="/auth/cooperative">Back to overview</Link>
        </Button>
        <Button asChild>
          <Link href="/auth/cooperative/subscription">
            View upgrade options
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
