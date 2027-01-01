"use client";
import { usePublicMode } from "@/components/landing/public-mode";
import { Promotions } from "@/components/marketing/offers";

import {
  address,
  phone,
  phoneHref,
  mailboxes,
  whatsappHref,
  channels as topics,
  type ContactChannel,
} from "@/lib/platform-contact";
import { useTurnstile } from "@/components/auth/turnstile";
import { PublicHelp } from "@/components/support/public-help";
import { useEffect, useRef, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  HelpCircle,
  Headphones,
  Presentation,
  Loader2,
  Mail,
  MapPin,
  Phone,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { SiteHeader } from "@/components/landing/site-header";
import { SiteFooter } from "@/components/landing/site-footer";

const channels = [
  ...(["support", "enquiry", "info"] as const).map((key) => ({
    icon: { support: Headphones, enquiry: Presentation, info: Mail }[key],
    title: mailboxes[key].title,
    lines: [mailboxes[key].email],
    note: mailboxes[key].detail,
    href: "mailto:" + mailboxes[key].email,
  })),
  {
    icon: MessageSquare,
    title: "WhatsApp",
    lines: [phone],
    href: whatsappHref,
    note: "Chat with our support team",
  },
  {
    icon: Phone,
    title: "Call us",
    lines: [phone],
    href: phoneHref,
  },
  {
    icon: MapPin,
    title: "Visit us",
    lines: [address],
    note: "Serving cooperatives nationwide",
  },
  {
    icon: Clock,
    title: "Business hours",
    lines: [
      "Monday to Friday: 9:00 AM to 5:00 PM",
      "Saturday: 10:00 AM to 2:00 PM",
    ],
  },
];

const questions = (open: boolean) => [
  {
    icon: HelpCircle,
    question: "How do I register my cooperative?",
    answer: open
      ? 'Select “Get Started” on the homepage, enter your cooperative details and verify your email. Use “Track application” to check your progress.'
      : 'New cooperative registrations are paused. If you have already started, select “Track application” above. Existing users can still sign in.',
  },
  {
    icon: MessageSquare,
    question: "What support do you offer?",
    answer:
      "Email support is included on every plan, with priority and dedicated support on higher tiers. We typically respond within 24 hours.",
  },
  {
    icon: Building2,
    question: "Is my data secure?",
    answer:
      "Access depends on your cooperative and your role. Keep your password and verification codes private. If you notice unexpected activity, contact support.",
  },
];

export default function ContactPage() {
  const faqs = questions(usePublicMode() === "open");
  const [channel, setChannel] = useState<ContactChannel>("enquiry");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const [error, setError] = useState("");
  const requestId = useRef("");
  const bot = useTurnstile("contact");
  useEffect(() => {
    if (!submitSuccess) return;
    const card = document.getElementById("contact-form");
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [submitSuccess]);
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting || !bot.ready) return;
    const form = e.currentTarget;
    setIsSubmitting(true);
    setError("");
    try {
      requestId.current ||= crypto.randomUUID();
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)),
          requestId: requestId.current,
          turnstileToken: bot.token,
        }),
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        setError(
          result.error || "We couldn’t send your message. Please try again.",
        );
        return;
      }
      requestId.current = "";
      setSubmitSuccess(true);
    } catch {
      setError(
        "We couldn’t confirm your message was sent. Check your connection and try again.",
      );
    } finally {
      setIsSubmitting(false);
      bot.reset();
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main>
        <Promotions page="contact" />
        <section className="border-b border-border bg-accent/40">
          <div className="mx-auto max-w-7xl px-4 py-10 text-center sm:px-6 lg:px-8 lg:py-14">
            <p className="text-sm font-medium uppercase tracking-wider text-primary">
              Contact
            </p>
            <h1 className="mx-auto mt-3 max-w-2xl text-balance text-4xl font-semibold tracking-tight text-foreground lg:text-5xl">
              How can we help?
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground">
              Get help with your account, explore our plans or arrange a demo
              for your cooperative.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-[2fr_3fr] lg:gap-14">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Contact our team
              </h2>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                Choose the team you need. We usually reply within 24 hours.
              </p>

              <ul className="mt-6 overflow-hidden rounded-2xl border border-border divide-y divide-border bg-card">
                {channels.map((channel) => (
                  <li
                    key={channel.title}
                    className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                      <channel.icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-foreground">
                        {channel.title}
                      </h3>
                      {channel.lines.map((line) =>
                        channel.href ? (
                          <a
                            key={line}
                            href={channel.href}
                            className="mt-0.5 block text-sm font-medium text-primary [overflow-wrap:anywhere] hover:underline"
                          >
                            {line}
                          </a>
                        ) : (
                          <p key={line} className="text-muted-foreground">
                            {line}
                          </p>
                        ),
                      )}
                      {channel.note && (
                        <p className="mt-1 text-sm text-muted-foreground/80">
                          {channel.note}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <PublicHelp inline />
            </div>

            <div
              id="contact-form"
              tabIndex={-1}
              className="min-w-0 scroll-mt-24 self-start rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
            >
              {submitSuccess ? (
                <div role="status" className="space-y-4">
                  <CheckCircle2 className="size-9 text-primary" />
                  <h2 className="text-2xl font-semibold">Message sent</h2>
                  <p className="leading-relaxed text-muted-foreground">
                    Thank you for contacting CoovantaOS. Our team usually
                    replies by email within 24 hours.
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => setSubmitSuccess(false)}
                  >
                    Send another message
                  </Button>
                </div>
              ) : (
                <>
                  <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                    Send us a message
                  </h2>
                  <p className="mt-2 leading-relaxed text-muted-foreground">
                    We’ll reply by email. Please leave out passwords, PINs and
                    verification codes.
                  </p>
                  <form
                    className="mt-8 space-y-5"
                    onSubmit={handleSubmit}
                    method="post"
                  >
                    <fieldset
                      disabled={isSubmitting}
                      className="min-w-0 space-y-5"
                    >
                      <div className="space-y-2">
                        <Label htmlFor="channel">
                          What do you need help with?
                        </Label>
                        <select
                          id="channel"
                          name="channel"
                          value={channel}
                          onChange={(e) =>
                            setChannel(e.target.value as ContactChannel)
                          }
                          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {topics.map((topic) => (
                            <option key={topic} value={topic}>
                              {mailboxes[topic].title}
                            </option>
                          ))}
                        </select>
                        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                          Your message goes to {mailboxes[channel].email}
                        </p>
                      </div>
                      <div className="grid gap-5 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="firstName">First name</Label>
                          <Input
                            id="firstName"
                            name="firstName"
                            maxLength={60}
                            placeholder="John"
                            required
                            className="h-11"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="lastName">Last name</Label>
                          <Input
                            id="lastName"
                            name="lastName"
                            maxLength={60}
                            placeholder="Doe"
                            required
                            className="h-11"
                          />
                        </div>
                      </div>

                      <div className="grid gap-5 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="email">Email address</Label>
                          <Input
                            id="email"
                            name="email"
                            maxLength={254}
                            type="email"
                            placeholder="john@example.com"
                            required
                            className="h-11"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="phone">Phone (optional)</Label>
                          <Input
                            id="phone"
                            name="phone"
                            maxLength={32}
                            type="tel"
                            placeholder="+234 XXX XXX XXXX"
                            className="h-11"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="cooperative">
                          Cooperative name (optional)
                        </Label>
                        <Input
                          id="cooperative"
                          name="cooperative"
                          maxLength={120}
                          placeholder="ABC Staff Cooperative Society"
                          className="h-11"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="subject">Subject</Label>
                        <Input
                          id="subject"
                          name="subject"
                          maxLength={120}
                          placeholder="How can we help you?"
                          required
                          className="h-11"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="message">Message</Label>
                        <Textarea
                          id="message"
                          name="message"
                          maxLength={1000}
                          placeholder="Tell us more about your inquiry..."
                          rows={5}
                          required
                        />
                      </div>

                      <p className="text-sm text-muted-foreground">
                        Up to 1,000 characters. Please leave out passwords and
                        account details.
                      </p>
                      {bot.field}
                      {error && (
                        <Alert variant="destructive">
                          <AlertDescription>{error}</AlertDescription>
                        </Alert>
                      )}
                      <Button
                        type="submit"
                        size="lg"
                        className="w-full"
                        disabled={isSubmitting || !bot.ready}
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="mr-2 size-4 animate-spin" />
                            Sending…
                          </>
                        ) : (
                          "Send message"
                        )}
                      </Button>
                    </fieldset>
                  </form>
                </>
              )}
            </div>
          </div>
        </section>

        <section
          id="custom-solutions"
          className="mx-auto max-w-7xl scroll-mt-24 px-4 pb-14 sm:px-6 lg:px-8"
        >
          <div className="rounded-2xl border border-border bg-accent/40 p-7 sm:p-10">
            <p className="text-sm font-medium uppercase tracking-wider text-primary">
              Custom solutions
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">
              More features for your cooperative
            </h2>
            <p className="mt-3 max-w-3xl text-muted-foreground">
              Basic, Standard and Premium are available at their published
              prices. Contact sales to discuss requirements beyond those plans,
              with a separately agreed scope, timeline and quote.
            </p>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                "Custom integrations with your existing tools",
                "Data migration and onboarding support",
                "Tailored reports and approval workflows",
                "Staff training and rollout planning",
              ].map((item) => (
                <li key={item} className="flex gap-3 text-sm">
                  <CheckCircle2 className="size-5 shrink-0 text-primary" />
                  {item}
                </li>
              ))}
            </ul>
            <Button asChild className="mt-7">
              <a href="#contact-form" onClick={() => setChannel("enquiry")}>
                Discuss your requirements
              </a>
            </Button>
          </div>
        </section>

        <section className="border-t border-border bg-muted/40 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-center text-2xl font-semibold tracking-tight text-foreground">
              Frequently asked questions
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-center text-muted-foreground">
              Quick answers to common questions about CoovantaOS
            </p>

            <ul className="mt-12 grid gap-6 md:grid-cols-3">
              {faqs.map((faq) => (
                <li
                  key={faq.question}
                  className="rounded-xl border border-border bg-card p-6"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
                    <faq.icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-semibold text-foreground">
                    {faq.question}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {faq.answer}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
