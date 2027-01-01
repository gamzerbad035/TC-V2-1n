"use client"
import {usePublicMode} from "./public-mode"
import {
  address,
  mailboxes,
  phone,
  phoneHref,
  whatsappHref,
} from "@/lib/platform-contact";
import { CookiePreferences } from "./cookie-preferences";
import Link from "@/components/shared/navigation-link";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { Logo } from "./logo";

const columns = [
  {
    title: "Product",
    links: [
      ["Features", "/#features"],
      ["How it works", "/#how-it-works"],
      ["Pricing", "/#pricing"],
      ["Newsletter", "/#newsletter"],
    ],
  },
  {
    title: "Help & access",
    links: [
      ["Register a cooperative", "/auth/register-org"],
      ["Find your cooperative", "/find-cooperative"],
      ["FAQs", "/#faq"],
      ["Contact us", "/contact"],
    ],
  },
];
const inboxes = [
  ["For enquiries", mailboxes.enquiry.email],
  ["For support", mailboxes.support.email],
  ["For general information", mailboxes.info.email],
] as const;

export function SiteFooter() {
 const mode=usePublicMode()
 const visibleColumns=mode==="open"?columns:[
 {title:"CoovantaOS",links:[[mode==="maintenance"?"Maintenance":"Launch countdown","/"],["Contact us","/contact"]]},
 {title:"Help & access",links:[["Track application","/auth/track-application"],["Find your cooperative","/find-cooperative"]]}]
  return (
    <footer className="border-t border-[#dce6f5] bg-[#f5f8fd] text-sm text-slate-600">
      <div className="mx-auto max-w-7xl px-5 pt-12 pb-24 sm:px-8 sm:pt-14">
        <div className="grid grid-cols-2 gap-x-5 gap-y-9 lg:grid-cols-[1.5fr_.8fr_1fr_1.15fr] lg:gap-x-8">
          <div className="col-span-2 lg:col-span-1">
            <Link className="inline-flex" href="/" aria-label="CoovantaOS home">
              <Logo />
            </Link>
            <p className="mt-4 max-w-xs leading-6">
              Membership, savings, loans and financial records for Nigerian
              cooperatives.
            </p>
            <address className="mt-4 flex max-w-xs items-start gap-2 text-[13px] leading-5 not-italic">
              <MapPin
                className="mt-0.5 size-4 shrink-0 text-blue-700"
                aria-hidden
              />
              {address}
            </address>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium text-[#103266]">
              <a
                href={phoneHref}
                className="inline-flex items-center gap-2 hover:text-primary"
              >
                <Phone className="size-4" aria-hidden />
                {phone}
              </a>
              <a
                href={whatsappHref}
                className="inline-flex items-center gap-2 hover:text-primary"
              >
                <MessageCircle className="size-4" aria-hidden />
                WhatsApp
              </a>
            </div>
          </div>
          {visibleColumns.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h3 className="font-semibold text-[#092353]">{title}</h3>
              <ul className="mt-4 space-y-3 text-[13px] leading-5">
                {links.map(([label, href]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="hover:text-primary hover:underline underline-offset-4"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          <div className="col-span-2 lg:col-span-1">
            <h3 className="font-semibold text-[#092353]">Email us</h3>
            <dl className="mt-4 space-y-3">
              {inboxes.map(([label, email]) => (
                <div key={email}>
                  <dt className="text-xs">{label}</dt>
                  <dd className="mt-0.5">
                    <a
                      href={`mailto:${email}`}
                      className="text-[13px] font-medium text-[#074bb9] underline-offset-4 hover:underline [overflow-wrap:anywhere]"
                    >
                      {email}
                    </a>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="mt-9 flex flex-col-reverse gap-4 border-t border-[#dce6f5] pt-5 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} CoovantaOS. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Link href="/privacy" className="hover:text-primary">
              Privacy policy
            </Link>
            <Link href="/terms" className="hover:text-primary">
              Terms of service
            </Link>
            <CookiePreferences />
          </div>
        </div>
      </div>
    </footer>
  );
}
