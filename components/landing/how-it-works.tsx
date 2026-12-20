import { Building2, UserRoundPlus, ClipboardCheck } from "lucide-react";

const steps = [
  {
    title: "Register your cooperative",
    description:
      "Enter your cooperative’s details, verify your email and choose a trial or paid plan.",
    icon: Building2,
  },
  {
    title: "Set up your workspace",
    description:
      "Invite members and set savings and loan terms that reflect your cooperative’s rules.",
    icon: UserRoundPlus,
  },
  {
    title: "Review member activity",
    description:
      "Check new applications, match payments to members and follow up on outstanding loans.",
    icon: ClipboardCheck,
  },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-20 bg-[#062363] text-white"
      aria-labelledby="setup-title"
    >
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-6 lg:px-8 lg:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sky-300">
          How it works
        </p>
        <h2
          id="setup-title"
          className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          Getting started with CoovantaOS
        </h2>
        <ol className="mt-9 grid gap-7 divide-y divide-white/20 md:grid-cols-3 md:gap-0 md:divide-x md:divide-y-0">
          {steps.map(({ title, description, icon: Icon }) => (
            <li
              key={title}
              className="pt-7 first:pt-0 md:px-7 md:pt-0 md:first:pl-0 md:last:pr-0 lg:px-10"
            >
              <Icon className="size-7 text-sky-300" aria-hidden="true" />
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-blue-100">
                {description}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
