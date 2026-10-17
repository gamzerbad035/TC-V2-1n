import { SectionHeading } from "./section-heading"

const steps = [
  {
    title: "Register in 5 minutes",
    description: "Fill out a simple form with your cooperative details and get verified quickly.",
  },
  {
    title: "Set up your system",
    description: "Add members, configure loan types and customize settings to match your cooperative.",
  },
  {
    title: "Start managing",
    description: "Process loans, track savings and run your cooperative efficiently from day one.",
  },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="How it works" title="Get started in 3 simple steps" />

        <ol className="relative mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          <div
            className="absolute left-[16.66%] right-[16.66%] top-7 hidden border-t border-dashed border-primary/30 md:block"
            aria-hidden="true"
          />
          {steps.map((step, index) => (
            <li key={step.title} className="relative flex flex-col items-center text-center">
              <span className="relative flex size-14 items-center justify-center rounded-full border-4 border-background bg-primary text-xl font-semibold text-primary-foreground shadow-md">
                {index + 1}
              </span>
              <h3 className="mt-6 text-xl font-semibold text-foreground">{step.title}</h3>
              <p className="mt-2 max-w-xs text-pretty text-muted-foreground">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
