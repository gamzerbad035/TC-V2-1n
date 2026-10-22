import {
  Building2,
  Landmark,
  PiggyBank,
  Users,
  Wallet,
  ClipboardList,
} from "lucide-react";
import { SectionHeading } from "./section-heading";

const features = [
  {
    title: "Member Management",
    description:
      "Register, approve and manage all cooperative members with detailed profiles and status tracking.",
    icon: Users,
  },
  {
    title: "Savings & Contributions",
    description:
      "Track monthly contributions, special savings and share purchases with automated balance calculations.",
    icon: PiggyBank,
  },
  {
    title: "Loan Management",
    description:
      "Process loan applications, manage approvals, track repayments and generate schedules automatically.",
    icon: Landmark,
  },
  {
    title: "Secure Digital Wallets",
    description:
      "Bank-grade security with integrated digital wallets for instant transfers and real-time tracking, compliant with Nigerian regulations.",
    icon: Wallet,
  },
  {
    title: "Activity History",
    description:
      "Review recorded actions and sign-ins, with history and export options based on your plan.",
    icon: ClipboardList,
  },
  {
    title: "Multi-Tenant",
    description:
      "Each cooperative has isolated, secure data with role-based access control.",
    icon: Building2,
  },
];

export function Features() {
  return (
    <section
      id="features"
      className="scroll-mt-24 border-y border-border bg-muted/40 py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Features"
          title="Everything your cooperative needs"
          description="From the first member registration to the last loan repayment, every workflow lives in one place."
        />

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="group rounded-2xl border border-border bg-background p-7 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg"
            >
              <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <feature.icon className="size-6" aria-hidden="true" />
              </span>
              <h3 className="mt-6 text-lg font-semibold text-foreground">
                {feature.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
