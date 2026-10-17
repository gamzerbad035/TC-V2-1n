import { Quote } from "lucide-react"
import { SectionHeading } from "./section-heading"

const testimonials = [
  {
    quote:
      "Before TrustCoop, we spent 3 days every month reconciling our books. Now it takes 3 hours. Our members finally trust the system.",
    name: "Treasurer",
    organization: "Nixon Group, Lagos",
    initials: "TR",
  },
  {
    quote: "The offline feature is a lifesaver. Our office has poor network, but TrustCoop works perfectly.",
    name: "Bamidele Ruth",
    organization: "RICCOM Cooperative",
    initials: "BR",
  },
  {
    quote:
      "We processed 50 loan applications in one week. Before, it took us a month. TrustCoop changed everything.",
    name: "Chairman",
    organization: "Dominium University Cooperative, Abuja",
    initials: "CH",
  },
]

export function Testimonials() {
  return (
    <section className="py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Testimonials"
          title="What cooperative leaders say"
          description="Real experiences from cooperatives using TrustCoop."
        />

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {testimonials.map((item) => (
            <figure key={item.name} className="flex flex-col rounded-2xl border border-border bg-background p-7 shadow-sm">
              <Quote className="size-8 text-brand-gold" aria-hidden="true" />
              <blockquote className="mt-4 flex-1 text-pretty leading-relaxed text-foreground">
                {item.quote}
              </blockquote>
              <figcaption className="mt-6 flex items-center gap-3 border-t border-border pt-5">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {item.initials}
                </span>
                <span className="flex flex-col">
                  <span className="text-sm font-semibold text-foreground">{item.name}</span>
                  <span className="text-sm text-muted-foreground">{item.organization}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
