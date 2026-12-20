import Image from "next/image";
import Link from "@/components/shared/navigation-link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Hero({ accountUrl }: { accountUrl?: string } = {}) {
  return (
    <section
      aria-labelledby="home-title"
      className="relative isolate overflow-hidden border-b border-blue-100 bg-gradient-to-br from-white via-[#f5faff] to-[#e1efff]"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.04fr_1fr] lg:gap-14 lg:px-8 lg:py-20">
        <div>
          <p className="flex items-center gap-3 text-xs font-semibold uppercase leading-5 tracking-[0.12em] text-[#0055c8]">
            <span
              className="h-0.5 w-7 shrink-0 bg-[#00a8dc]"
              aria-hidden="true"
            />
            For Nigerian cooperatives
          </p>
          <h1
            id="home-title"
            className="mt-5 font-semibold leading-[1.08] tracking-[-0.045em] text-[#062363] text-[clamp(1.875rem,9.7vw,4rem)] lg:text-[clamp(2.875rem,4.4vw,3.625rem)]"
          >
            Your cooperative,
            <span className="block text-[#0055e7]">in one place.</span>
          </h1>
          <p className="mt-6 max-w-[33rem] text-pretty text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
            Manage member records, savings and loans with CoovantaOS. Your team
            can track every contribution, and members can check their own
            balances and repayments.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              asChild
              size="lg"
              className="h-12 rounded-xl px-6 text-base shadow-sm"
            >
              <Link href={accountUrl || "/auth/register-org?plan=trial"}>
                {accountUrl ? "Open account" : "Start free trial"}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 rounded-xl border-blue-200 bg-white px-6 text-base text-[#062363]"
            >
              <Link href="#pricing">View plans</Link>
            </Button>
          </div>
          {!accountUrl && (
            <>
              <p className="mt-3 text-sm text-slate-600">
                Try it free for 7 days. No payment required.
              </p>
              <Link
                href="/find-cooperative"
                className="mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                Find your cooperative{" "}
                <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            </>
          )}
        </div>
        <div className="relative mx-auto w-full max-w-xl">
          <div
            aria-hidden
            className="absolute -right-4 -top-4 -z-10 h-2/3 w-2/3 rounded-tr-[5rem] border-r-2 border-t-2 border-sky-300 sm:-right-5 sm:-top-5 sm:rounded-tr-[7rem]"
          />
          <div
            aria-hidden
            className="absolute -bottom-2 -left-2 -z-10 h-2/3 w-2/3 rounded-bl-[4.5rem] bg-[#0055e7] sm:-bottom-3 sm:-left-3 sm:rounded-bl-[6.5rem]"
          />
          <div className="relative aspect-[6/5] overflow-hidden rounded-2xl rounded-tr-[4rem] rounded-bl-[4rem] shadow-xl shadow-blue-950/10 sm:rounded-tr-[6rem] sm:rounded-bl-[6rem] lg:aspect-[1.14]">
            <Image
              src="/images/hero-cooperative.png"
              alt="Cooperative officers reviewing records together at a laptop"
              fill
              priority
              sizes="(min-width: 1280px) 568px, (min-width: 1024px) 45vw, 100vw"
              className="object-cover object-[50%_43%]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
