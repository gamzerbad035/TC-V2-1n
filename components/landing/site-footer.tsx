import { address, mailboxes, phone, phoneHref } from "@/lib/platform-contact";
import { CookiePreferences } from "./cookie-preferences";
import Link from "@/components/shared/navigation-link";
import { Database, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { Logo } from "./logo";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/#features" },
      { label: "How It Works", href: "/#how-it-works" },
      { label: "Pricing", href: "/#pricing" },
      { label: "Request Demo", href: "/contact" },
      { label: "Newsletter", href: "/#newsletter" },
    ],
  },
  {
    title: "Access",
    links: [
      { label: "Register Cooperative", href: "/auth/register-org" },
      { label: "Find your cooperative", href: "/find-cooperative" },
    ],
  },
  {
    title: "Support & Legal",
    links: [
      { label: "Contact Us", href: "/contact" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms of Service", href: "/terms" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
          <div>
            <Logo />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Digital cooperative management designed specifically for Nigerian
              staff multipurpose cooperative societies. Streamline operations,
              increase transparency and grow your membership.
            </p>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-foreground">
              <li className="flex items-center gap-2">
                <ShieldCheck
                  className="size-4 text-primary"
                  aria-hidden="true"
                />
                NDPA 2023 compliant
              </li>
              <li className="flex items-center gap-2">
                <Database className="size-4 text-primary" aria-hidden="true" />
                Secure cloud hosting
              </li>
            </ul>
          </div>

          <div className="grid gap-8 sm:grid-cols-3">
            {columns.map((column) => (
              <div key={column.title}>
                <h3 className="text-sm font-semibold text-foreground">
                  {column.title}
                </h3>
                <ul className="mt-4 flex flex-col gap-3 text-sm">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-muted-foreground transition-colors hover:text-primary"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                  {column.title === "Support & Legal" && (
                    <li>
                      <CookiePreferences />
                    </li>
                  )}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 grid items-start gap-4 border-t border-border pt-8 text-sm text-muted-foreground md:grid-cols-3">
          <div className="min-w-0 space-y-2">
            {Object.values(mailboxes).map(({ email, title }) => (
              <a
                key={email}
                href={`mailto:${email}`}
                aria-label={`${title} · ${email}`}
                className="flex items-center gap-2 hover:text-primary"
              >
                <Mail className="size-4 shrink-0" aria-hidden="true" />
                <span className="[overflow-wrap:anywhere]">{email}</span>
              </a>
            ))}
          </div>
          <a
            href={phoneHref}
            className="flex items-center gap-2 hover:text-primary"
          >
            <Phone className="size-4 shrink-0" aria-hidden="true" />
            {phone}
          </a>
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {address}
          </p>
        </div>

        <p className="mt-8 border-t border-border pt-6 text-center text-sm text-muted-foreground">
          &copy; {new Date().getFullYear()} CoovantaOS. All rights reserved.
          Built for Nigerian Cooperatives.
        </p>
      </div>
    </footer>
  );
}
