"use client";

import { useState } from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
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
    lines: ["support@trustcoopapp.com"],
    note: "For general inquiries and support",
    href: "mailto:support@trustcoopapp.com",
  },
  {
    icon: Phone,
    title: "Call us",
    lines: ["+234 706 059 6914"],
    note: "Monday to Friday, 9am to 5pm WAT",
    href: "tel:+2347060596914",
  },
  {
    icon: MapPin,
    title: "Visit us",
    lines: ["No 1 Ogunsiji Close", "S & P Estate, Ikeja, Lagos"],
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

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setIsSubmitting(true);

    const data = new FormData(form);
    const subject = String(data.get("subject") || "Custom features inquiry");
    const body = [
      `Name: ${data.get("firstName")} ${data.get("lastName")}`,
      `Email: ${data.get("email")}`,
      `Phone: ${data.get("phone") || "Not provided"}`,
      `Cooperative: ${data.get("cooperative") || "Not provided"}`,
      "",
      String(data.get("message") || ""),
    ].join("\n");
    window.location.href = `mailto:support@trustcoopapp.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setIsSubmitting(false);
    setSubmitSuccess(true);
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
              Have questions about TrustCoop or want a demo? Our team is here to
              help your cooperative succeed.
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
                            className="block text-muted-foreground transition-colors hover:text-primary"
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
            </div>

            <div
              id="contact-form"
              className="scroll-mt-24 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
            >
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Send us a message
              </h2>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                Tell us what you need. Your email app will open with a draft to
                review and send to our team.
              </p>

              {submitSuccess && (
                <Alert className="mt-6 border-primary/30 bg-accent">
                  <CheckCircle2 className="size-4 text-primary" />
                  <AlertDescription className="text-foreground">
                    Your email draft is ready. Send it from your email app to
                    contact our team. If it did not open, email
                    support@trustcoopapp.com directly.
                  </AlertDescription>
                </Alert>
              )}

              <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">First name</Label>
                    <Input
                      id="firstName"
                      name="firstName"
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
                    placeholder="ABC Staff Cooperative Society"
                    className="h-11"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="subject">Subject</Label>
                  <Input
                    id="subject"
                    name="subject"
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
                    placeholder="Tell us more about your inquiry..."
                    rows={5}
                    required
                  />
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      Preparing email…
                    </>
                  ) : (
                    "Prepare email"
                  )}
                </Button>
              </form>
            </div>
          </div>
        </section>

        <section className="border-t border-border bg-muted/40 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-center text-2xl font-semibold tracking-tight text-foreground">
              Frequently asked questions
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-center text-muted-foreground">
              Quick answers to common questions about TrustCoop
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
