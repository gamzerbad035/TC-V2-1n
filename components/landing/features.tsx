import {
  ChartColumn,
  Landmark,
  PiggyBank,
  Users,
  Wallet,
  ContactRound,
} from "lucide-react";

const features = [
  {
    title: "Member records",
    description:
      "Invite members, review applications and keep each member’s contact details and status together.",
    icon: Users,
  },
  {
    title: "Savings and contributions",
    description:
      "Set up savings programmes and follow each member’s contributions and withdrawals.",
    icon: PiggyBank,
  },
  {
    title: "Loans and repayments",
    description:
      "Review loan applications, follow repayments and see what each borrower still owes.",
    icon: Landmark,
  },
  {
    title: "Wallets and transfers",
    description:
      "Match verified bank transfers to members and keep operating funds separate from member balances.",
    icon: Wallet,
  },
  {
    title: "Member portal",
    description:
      "Give members a place to check balances, follow applications and ask their cooperative for help.",
    icon: ContactRound,
  },
  {
    title: "Reports and exports",
    description:
      "Review trends by date and export member, loan and transaction records on Standard and Premium.",
    icon: ChartColumn,
  },
];

export function Features() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="scroll-mt-20 bg-white"
    >
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-6 sm:py-20 lg:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          Features
        </p>
        <h2
          id="features-title"
          className="mt-3 text-balance text-3xl font-semibold tracking-tight text-[#062363] sm:text-4xl"
        >
          Tools for everyday cooperative work
        </h2>
        <ul className="mt-8 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ title, description, icon: Icon }) => (
            <li
              key={title}
              className="flex gap-4 border-t border-slate-200 py-6 sm:py-8"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#edf5ff] text-[#0055e7]">
                <Icon className="size-[22px]" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-lg font-semibold leading-6 text-[#062363]">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
