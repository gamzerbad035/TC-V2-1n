import { Check, ChevronLeft, ShieldCheck } from "lucide-react";
import { OfferPrice } from "@/components/marketing/offers";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";

const steps = [
  ["Choose a plan", "Trial or paid subscription"],
  ["Cooperative profile", "Identity and web address"],
  ["Registration details", "Certificate and contacts"],
  ["Documents and administrator", "Evidence and account security"],
  ["Verification", "Verify email and review"],
];

export function RegistrationProgress({
  step,
  plan,
  disabled,
  onReturn,
  price,
}: {
  step: number;
  plan: SubscriptionPlan;
  disabled: boolean;
  onReturn: (step: number) => void;
  price?: number;
}) {
  return (
    <aside className="min-w-0 rounded-t-2xl bg-[#08275e] text-white lg:rounded-l-3xl lg:rounded-tr-none lg:bg-[linear-gradient(155deg,#0a3984,#08275e_52%,#061c45)]">
      <div className="px-5 py-4 sm:px-7 lg:sticky lg:top-5 lg:px-7 lg:py-9">
        <div className="flex items-center justify-between gap-2 lg:block">
          <h1 className="text-sm font-semibold tracking-tight lg:text-[23px] lg:leading-8">
            Register your cooperative
          </h1>
          <span className="shrink-0 text-xs text-blue-100 lg:hidden">
            Step {step} of 5
          </span>
        </div>
        <ol
          aria-label="Registration progress"
          className="mt-3 flex gap-1.5 lg:mt-8 lg:block"
        >
          {steps.map(([name, description], i) => {
            const index = i + 1,
              done = index < step,
              active = index === step;
            const content = (
              <>
                <span
                  aria-hidden
                  className={`relative z-10 hidden size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold lg:grid ${active ? "border-white bg-white text-blue-800 ring-4 ring-blue-400/30" : done ? "border-sky-300 bg-sky-300 text-[#092353]" : "border-blue-300/40 bg-[#0b306b] text-blue-100"}`}
                >
                  {done ? <Check className="size-4" /> : index}
                </span>
                <span className="min-w-0 max-lg:sr-only">
                  <span
                    className={`block text-sm font-semibold ${done || active ? "text-white" : "text-blue-100"}`}
                  >
                    {name}
                  </span>
                  <span className="mt-0.5 block text-xs text-blue-100/85">
                    {description}
                  </span>
                </span>
              </>
            );
            return (
              <li
                key={name}
                aria-current={active ? "step" : undefined}
                className="relative flex-1 lg:pb-6 lg:last:pb-0"
              >
                {index < steps.length && (
                  <span
                    aria-hidden
                    className={`absolute left-4 top-6 hidden h-full w-px lg:block ${done ? "bg-sky-300" : "bg-blue-200/30"}`}
                  />
                )}
                <span
                  aria-hidden
                  className={`block h-1 rounded-full lg:hidden ${active ? "bg-white" : done ? "bg-sky-300" : "bg-blue-200/30"}`}
                />
                {done ? (
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`Edit ${name.toLowerCase()}`}
                    onClick={() => onReturn(index)}
                    className="relative hidden w-full items-center gap-3 rounded-lg text-left hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 lg:flex"
                  >
                    {content}
                  </button>
                ) : (
                  <div className="flex items-center gap-3">{content}</div>
                )}
              </li>
            );
          })}
        </ol>
        {step > 1 && (
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/15 pt-4 lg:mt-8 lg:block lg:pt-6">
            <div className="min-w-0">
              <p className="hidden text-xs text-blue-100 lg:block">Your plan</p>
              <p className="text-xs font-semibold lg:mt-1 lg:text-sm">
                {SUBSCRIPTION_PLANS[plan].name.replace(" - ", " · ")}
              </p>
              <p className="mt-1 text-xs text-blue-100 lg:text-sm">
                {plan === "trial" ? (
                  "7 days · No payment required"
                ) : (
                  <OfferPrice plan={plan} override={price} />
                )}
              </p>
            </div>
            <button
              type="button"
              disabled={disabled}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-sky-200 hover:underline lg:mt-3"
              onClick={() => onReturn(1)}
            >
              <ChevronLeft className="size-3.5" aria-hidden />
              Change plan
            </button>
          </div>
        )}
        {step === 1 && (
          <p className="mt-8 hidden items-start gap-2 border-t border-white/15 pt-5 text-xs leading-5 text-blue-100 lg:flex">
            <ShieldCheck className="size-5 shrink-0 text-sky-300" aria-hidden />
            Have your registration certificate and administrator’s email ready.
          </p>
        )}
      </div>
    </aside>
  );
}
