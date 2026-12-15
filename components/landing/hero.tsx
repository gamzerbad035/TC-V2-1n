import Image from "next/image";
import Link from "@/components/shared/navigation-link";
import {
  ArrowRight,
  KeyRound,
  Database,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const trustPoints = [
  { label: "Bank-grade encryption", icon: Lock },
  { label: "NDPA 2023 compliant", icon: ShieldCheck },
  { label: "Secure cloud hosting", icon: Database },
];

export function Hero({ accountUrl }: { accountUrl?: string } = {}) {
  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-8 lg:py-24">
        <div className="min-w-0">
          <p className="inline-flex max-w-full items-start gap-2 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-muted-foreground sm:text-sm">
            <span
              className="mt-1 size-2 shrink-0 rounded-full bg-brand-gold"
              aria-hidden="true"
            />
            <span className="min-w-0 leading-relaxed">
              Built for Nigerian cooperative societies
            </span>
          </p>

          <h1 className="mt-6 text-balance text-4xl font-semibold leading-[1.1] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            Digital cooperative management,{" "}
            <span className="text-primary">made simple.</span>
          </h1>

          <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            CoovantaOS digitizes member management, savings tracking, loan
            processing and financial operations, with compliance at its core.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button asChild size="lg" className="h-12 px-6 text-base">
              <Link href={accountUrl || "/auth/register-org?plan=trial"}>
                {accountUrl ? "Open account" : "Start free trial"}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 px-6 text-base"
            >
              <Link href="#pricing">View plans</Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Register online and choose your 7-day trial. No payment or demo
            booking required.
          </p>

          <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-border pt-6">
            {trustPoints.map((point) => (
              <li
                key={point.label}
                className="flex items-center gap-2 text-sm font-medium text-foreground"
              >
                <point.icon
                  className="size-4 text-primary"
                  aria-hidden="true"
                />
                {point.label}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto min-w-0 w-full max-w-md lg:max-w-none">
          <div
            className="absolute -inset-3 -z-10 rounded-[2rem] bg-accent"
            aria-hidden="true"
          />
          <div className="relative aspect-[4/5] overflow-hidden rounded-3xl border border-border shadow-xl">
            <Image
              src="/images/hero-cooperative.png"
              alt="Cooperative officers reviewing savings and loan records together on a laptop"
              fill
              priority
              sizes="(min-width: 1024px) 40vw, 90vw"
              className="object-cover"
            />
          </div>

          <div className="absolute -bottom-5 left-4 flex items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 shadow-lg sm:-left-6">
            <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-foreground">
                NDPA 2023
              </span>
              <span className="text-xs text-muted-foreground">
                Data protection compliant
              </span>
            </span>
          </div>

          <div className="absolute -top-4 right-4 flex items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 shadow-lg sm:-right-4">
            <span className="flex size-10 items-center justify-center rounded-lg bg-brand-gold text-brand-gold-foreground">
              <KeyRound className="size-5" aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-foreground">
                Secure sign-in
              </span>
              <span className="text-xs text-muted-foreground">
                Cooperative ID and password
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
