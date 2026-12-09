import { CooperativePortalIdentity } from "@/components/auth/portal-host";
import type React from "react"
import Image from "next/image"
import Link from "@/components/shared/portal-link"
import { ArrowLeft, Database, ShieldCheck, TrendingUp, Users, Wallet } from "lucide-react"
import { Logo } from "@/components/landing/logo"
import { cn } from "@/lib/utils"

interface AuthLayoutProps {
  children: React.ReactNode
  title: string
  subtitle: string
  showFeatures?: boolean
  badge?: string
}

const features = [
  {
    icon: ShieldCheck,
    title: "Bank-grade security",
    description: "Encrypted data with every cooperative fully isolated.",
  },
  {
    icon: Wallet,
    title: "Digital wallets",
    description: "Deposits, withdrawals and transfers tracked in real time.",
  },
  {
    icon: Users,
    title: "Member management",
    description: "One organised record for every member and contribution.",
  },
  {
    icon: TrendingUp,
    title: "Loan processing",
    description: "From application to disbursement in a single workflow.",
  },
]

export function AuthLayout({ children, title, subtitle, showFeatures = true, badge }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen bg-[#0a0f1c]">
      {showFeatures && (
        <aside className="relative hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:w-1/2 xl:w-[55%]">
          <Image
            src="/images/hero-cooperative.png"
            alt=""
            fill
            priority
            sizes="(min-width: 1024px) 55vw, 0px"
            className="object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/80 to-primary/50" />

          <div className="relative z-10 flex w-full flex-col justify-between p-12 xl:p-16">
            <Link href="/" aria-label="CoovantaOS home" className="w-fit">
              <Logo tone="light" />
            </Link>

            <div className="max-w-lg">
              {badge && (
                <span className="mb-5 inline-flex items-center rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3 py-1 text-sm font-medium text-brand-gold">
                  {badge}
                </span>
              )}
              <h1 className="text-balance text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
                Run your cooperative with confidence
              </h1>
              <p className="mt-5 text-pretty text-lg leading-relaxed text-primary-foreground/75">
                Member records, savings, loans and wallets in one secure platform built for Nigerian staff
                cooperative societies.
              </p>

              <ul className="mt-10 grid grid-cols-2 gap-x-6 gap-y-7">
                {features.map((feature) => (
                  <li key={feature.title} className="flex gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/10 text-brand-gold">
                      <feature.icon className="size-5" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">{feature.title}</span>
                      <span className="mt-0.5 block text-sm leading-relaxed text-primary-foreground/65">
                        {feature.description}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <ul className="flex flex-wrap gap-x-6 gap-y-2 border-t border-primary-foreground/15 pt-6 text-sm text-primary-foreground/75">
              <li className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-brand-gold" aria-hidden="true" />
                NDPA 2023 compliant
              </li>
              <li className="flex items-center gap-2">
                <Database className="size-4 text-brand-gold" aria-hidden="true" />
                Secure cloud hosting
              </li>
            </ul>
          </div>
        </aside>
      )}

      <div className={cn("flex flex-1 flex-col", showFeatures && "lg:w-1/2 xl:w-[45%]")}>
        <div className="flex items-center justify-between px-6 pt-6 lg:px-12">
          <Link href="/" aria-label="CoovantaOS home" className={cn(showFeatures && "lg:invisible")}>
            <Logo tone="light" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-gray-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to home
          </Link>
        </div>

        <main className="flex flex-1 items-center justify-center p-6 lg:p-12">
          <div className="w-full max-w-md">
            <div className="mb-8">
              <h2 className="text-balance text-2xl font-semibold tracking-tight text-white lg:text-3xl">{title}</h2>
              <p className="mt-2 text-gray-400">{subtitle}</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 shadow-2xl shadow-black/20 sm:p-8">
              <CooperativePortalIdentity />{children}
            </div>
          </div>
        </main>

        <footer className="p-6 text-center">
          <p className="text-sm text-gray-500">
            By continuing, you agree to our{" "}
            <Link href="/terms" className="text-[#818cf8] transition-colors hover:text-[#a5b4fc]">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-[#818cf8] transition-colors hover:text-[#a5b4fc]">
              Privacy Policy
            </Link>
          </p>
        </footer>
      </div>
    </div>
  )
}
