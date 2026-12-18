import { mailboxes } from "@/lib/platform-contact";
import { CooperativePortalIdentity } from "@/components/auth/portal-host";
import type React from "react"
import Link from "@/components/shared/portal-link"
import { ArrowLeft } from "lucide-react"
import { Logo } from "@/components/landing/logo"
import { cn } from "@/lib/utils"

interface AuthShellProps {
  title: string
  description?: React.ReactNode
  icon?: React.ReactNode
  iconClassName?: string
  children: React.ReactNode
}

export function AuthShell({ title, description, icon, iconClassName, children }: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-muted/40">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="CoovantaOS home">
            <Logo />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <div className="text-center">
              {icon && (
                <span
                  className={cn(
                    "mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-accent text-primary",
                    iconClassName,
                  )}
                >
                  {icon}
                </span>
              )}
              <h1 className="text-balance text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
              {description && (
                <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">{description}</p>
              )}
            </div>
            <div className="mt-8"><CooperativePortalIdentity />{children}</div>
          </div>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            Need help? Email{" "}
            <a href={`mailto:${mailboxes.support.email}`} className="font-medium text-primary hover:underline">
              {mailboxes.support.email}
            </a>
          </p>
        </div>
      </main>
    </div>
  )
}
