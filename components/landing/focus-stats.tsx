import { Shield, TrendingUp, Users } from "lucide-react"
import { SectionHeading } from "./section-heading"

const focusAreas = [
  {
    title: "Staff Cooperatives",
    description:
      "Designed for organizations with employee-based cooperative societies that need robust member management and governance tools.",
    icon: Users,
  },
  {
    title: "Multipurpose Operations",
    description:
      "Thrift savings, credit facilities, welfare programs and share capital management in one integrated platform.",
    icon: TrendingUp,
  },
  {
    title: "Regulatory Compliance",
    description:
      "Built-in compliance with Nigerian cooperative laws, NDPA 2023 data protection and industry best practices.",
    icon: Shield,
  },
]

const stats = [
  { value: "50,000+", label: "Active members", note: "Growing since 2025" },
  { value: "300+", label: "Trusted cooperatives", note: "Nationwide in 2025" },
  { value: "₦1B+", label: "Transactions processed", note: "Since launch in 2025" },
]

export function FocusStats() {
  return (
    <>
      <section className="border-y border-border bg-muted/40 py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Our core focus"
            title="Specialized for staff multipurpose cooperatives"
            description="One platform shaped around how Nigerian cooperative societies actually operate."
          />
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {focusAreas.map((area) => (
              <div
                key={area.title}
                className="rounded-2xl border border-border bg-background p-7 transition-shadow hover:shadow-md"
              >
                <span className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <area.icon className="size-6" aria-hidden="true" />
                </span>
                <h3 className="mt-6 text-lg font-semibold text-foreground">{area.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{area.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-primary text-primary-foreground" aria-label="CoovantaOS in numbers">
        <div className="mx-auto grid max-w-7xl divide-y divide-primary-foreground/15 px-4 sm:px-6 md:grid-cols-3 md:divide-x md:divide-y-0 lg:px-8">
          {stats.map((stat) => (
            <div key={stat.label} className="px-6 py-10 text-center md:py-14">
              <p className="text-4xl font-semibold tracking-tight text-brand-gold sm:text-5xl">{stat.value}</p>
              <p className="mt-3 text-base font-medium">{stat.label}</p>
              <p className="mt-1 text-sm text-primary-foreground/70">{stat.note}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
