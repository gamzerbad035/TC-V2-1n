"use client"

import { useState } from "react"
import { Building2, CheckCircle2, Clock, HelpCircle, Loader2, Mail, MapPin, MessageSquare, Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { SiteHeader } from "@/components/landing/site-header"
import { SiteFooter } from "@/components/landing/site-footer"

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
    lines: ["Monday to Friday: 9:00 AM to 5:00 PM", "Saturday: 10:00 AM to 2:00 PM"],
  },
]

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
]

export default function ContactPage() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitSuccess, setSubmitSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    setIsSubmitting(true)

    await new Promise((resolve) => setTimeout(resolve, 1000))

    setIsSubmitting(false)
    setSubmitSuccess(true)
    form.reset()

    setTimeout(() => setSubmitSuccess(false), 5000)
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main>
        <section className="border-b border-border bg-accent/40">
          <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8 lg:py-20">
            <p className="text-sm font-medium uppercase tracking-wider text-primary">Contact</p>
            <h1 className="mx-auto mt-3 max-w-2xl text-balance text-4xl font-semibold tracking-tight text-foreground lg:text-5xl">
              Let&apos;s talk about your cooperative
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground">
              Have questions about TrustCoop or want a demo? Our team is here to help your cooperative succeed.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-[2fr_3fr] lg:gap-14">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">Contact information</h2>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                Reach us through any of these channels. We typically respond within 24 hours.
              </p>

              <ul className="mt-8 flex flex-col gap-3">
                {channels.map((channel) => (
                  <li key={channel.title} className="flex items-start gap-4 rounded-xl border border-border bg-card p-5">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                      <channel.icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-foreground">{channel.title}</h3>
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
                      {channel.note && <p className="mt-1 text-sm text-muted-foreground/80">{channel.note}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">Send us a message</h2>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                Fill out the form and we&apos;ll get back to you as soon as possible.
              </p>

              {submitSuccess && (
                <Alert className="mt-6 border-primary/30 bg-accent">
                  <CheckCircle2 className="size-4 text-primary" />
                  <AlertDescription className="text-foreground">
                    Thank you for contacting us. We&apos;ve received your message and will reply within 24 hours.
                  </AlertDescription>
                </Alert>
              )}

              <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">First name</Label>
                    <Input id="firstName" placeholder="John" required className="h-11" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName">Last name</Label>
                    <Input id="lastName" placeholder="Doe" required className="h-11" />
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email address</Label>
                    <Input id="email" type="email" placeholder="john@example.com" required className="h-11" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone (optional)</Label>
                    <Input id="phone" type="tel" placeholder="+234 XXX XXX XXXX" className="h-11" />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="cooperative">Cooperative name (optional)</Label>
                  <Input id="cooperative" placeholder="ABC Staff Cooperative Society" className="h-11" />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="subject">Subject</Label>
                  <Input id="subject" placeholder="How can we help you?" required className="h-11" />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="message">Message</Label>
                  <Textarea id="message" placeholder="Tell us more about your inquiry..." rows={5} required />
                </div>

                <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    "Send message"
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
                <li key={faq.question} className="rounded-xl border border-border bg-card p-6">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
                    <faq.icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-semibold text-foreground">{faq.question}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{faq.answer}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
