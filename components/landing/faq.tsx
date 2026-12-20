import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SectionHeading } from "./section-heading";

const faqs = [
  {
    question: "Can I start for free?",
    answer:
      "Yes. Register online and choose the 7-day free trial. No payment is required. Your trial starts when you verify your email and includes up to 10 members and one administrator. Choose a paid plan whenever you are ready.",
  },
  {
    question: "What payment methods do you accept?",
    answer:
      "We accept bank transfer, debit cards and USSD payments. All prices are in Nigerian Naira, so no dollar conversion is needed.",
  },
  {
    question: "Can I cancel anytime?",
    answer:
      "You can choose not to renew. Paid access continues until the end of your current subscription term.",
  },
  {
    question: "Who can see our cooperative’s records?",
    answer:
      "Members sign in to view their own records. On Standard and Premium, administrators can assign staff roles to control which records and actions each person can access.",
  },
  {
    question: "What if we have more than 500 members?",
    answer:
      "Our Premium plan supports unlimited members at the published price. Choose Premium during registration. Contact sales if you need additional features or a custom scope.",
  },
  {
    question: "Can multiple people access the system?",
    answer:
      "Standard supports up to five administrators. Premium supports unlimited administrators. Members use their own portal.",
  },
  {
    question: "Do you offer training?",
    answer:
      "The Premium plan includes free training sessions. For other plans, we offer affordable training packages.",
  },
  {
    question: "What if I need help?",
    answer:
      "Basic includes email support. Standard adds phone support. Premium includes a dedicated account manager.",
  },
  {
    question: "Is there a discount for annual payment?",
    answer:
      "Annual prices are shown in the pricing section. Review the payment quote before checking out through Paystack.",
  },
];

export function Faq() {
  return (
    <section
      id="faq"
      className="scroll-mt-24 border-y border-border bg-muted/40 py-20 lg:py-24"
    >
      <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:px-8">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            align="left"
            eyebrow="FAQ"
            title="Frequently asked questions"
            description="Can't find what you're looking for? Our team is happy to walk you through CoovantaOS."
          />
          <Button asChild variant="outline" size="lg" className="mt-8">
            <Link href="/contact">Talk to our team</Link>
          </Button>
        </div>

        <Accordion
          type="single"
          collapsible
          className="rounded-2xl border border-border bg-background px-6"
        >
          {faqs.map((faq, index) => (
            <AccordionItem key={faq.question} value={`item-${index}`}>
              <AccordionTrigger className="py-5 text-left text-base font-medium text-foreground hover:no-underline">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-base leading-relaxed text-muted-foreground">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
