"use client";

import { address, contact, phone, phoneHref } from "@/lib/platform-contact";
import { useTurnstile } from "@/components/auth/turnstile";
import { PublicHelp } from "@/components/support/public-help";
import { useEffect, useRef, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  HelpCircle,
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
  {
    icon: Mail,
    title: "Email us",
    lines: [contact],
    note: "For general inquiries and support",
    href: `mailto:${contact}`,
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

const faqs = [
  {
    icon: HelpCircle,
    question: "How do I register my cooperative?",
    answer:
      'Click "Get Started" on the homepage, fill in your cooperative details and complete verification. You will be up and running in minutes.',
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
      "Yes. We use bank-grade encryption and every cooperative's data is completely isolated, in line with Nigerian data protection regulations.",
  },
];

export default function ContactPage() {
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
        <section className="border-b border-border bg-accent/40">
          <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8 lg:py-20">
            <p className="text-sm font-medium uppercase tracking-wider text-primary">
              Contact
            </p>
            <h1 className="mx-auto mt-3 max-w-2xl text-balance text-4xl font-semibold tracking-tight text-foreground lg:text-5xl">
              Let&apos;s talk about your cooperative
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground">
              Have questions about CoovantaOS or want a demo? Our team is here
              to help your cooperative succeed.
            </p>
          </div>
        </section>

        <section
          id="custom-solutions"
          className="mx-auto max-w-7xl scroll-mt-24 px-4 pt-14 sm:px-6 lg:px-8"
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
              <a href="#contact-form">Discuss your requirements</a>
            </Button>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-[2fr_3fr] lg:gap-14">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Contact information
              </h2>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                Reach us through any of these channels. We typically respond
                within 24 hours.
              </p>

              <ul className="mt-8 flex flex-col gap-3">
                {channels.map((channel) => (
                  <li
                    key={channel.title}
                    className="flex items-start gap-4 rounded-xl border border-border bg-card p-5"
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
                            className="block break-words text-muted-foreground transition-colors hover:text-primary"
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
                    Tell us how we can help. We’ll reply to the email address
                    you provide.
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
