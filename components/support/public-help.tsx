"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageCircle, X } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";

const questions = [
  {
    question: "How do I register my cooperative?",
    answer:
      "Choose a plan, complete the registration form and verify your email. Free trials start after verification. For a paid plan, we submit your application for review once Paystack confirms your payment. Your subscription starts upon approval.",
  },
  {
    question: "How do members join?",
    answer:
      "Ask your cooperative for its member registration link. Use that link to create your member account, or contact your cooperative administrator if you need help joining.",
  },
  {
    question: "How do I sign in?",
    answer:
      "Cooperative administrators sign in with their Cooperative ID and password. Members and staff should use their respective sign-in pages. If two-factor authentication is enabled, enter your authenticator code when requested.",
  },
  {
    question: "I haven’t received my email code. What should I do?",
    answer:
      "Check your spam or junk folder and confirm that your email address is correct. Use Resend code when available and enter the latest code. Never share your verification code or password.",
  },
  {
    question: "I paid but my account is not active. What next?",
    answer:
      "Payment verification and cooperative approval are separate steps. Check your registration status for the latest update. If you were charged and payment is still unconfirmed, contact support with your payment reference before making another payment.",
  },
  {
    question: "Which subscription should I choose?",
    answer:
      "Compare the plans in the pricing section for current prices, member limits and included features. Choose the plan that fits your cooperative. Existing cooperatives can review plan changes from their subscription page.",
  },
  {
    question: "How do I recover access to my account?",
    answer:
      "Use the password recovery option on your sign-in page. Members can also contact their cooperative administrator. For cooperative account access issues, contact CoovantaOS support. Do not send passwords, verification codes or payment secret keys.",
  },
  {
    question: "How can I speak to support?",
    answer:
      "Sign in to open your support conversation. Cooperatives can contact CoovantaOS, and members can contact their own cooperative. If you cannot sign in, use the Contact page to reach our team.",
  },
];

export function PublicHelp({ inline = false }: { inline?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div data-help-overlay={inline?undefined:""}
      className={
        inline ? "mt-4 flex justify-center" : "fixed bottom-5 right-5 z-50"
      }
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            className={
              inline
                ? "h-10 bg-transparent text-primary shadow-none hover:bg-blue-50"
                : "h-12 rounded-full bg-emerald-700 px-5 text-white shadow-lg hover:bg-emerald-800"
            }
            aria-label={open ? "Close help" : "Open help"}
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" /> Live help
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="end"
          sideOffset={12}
          aria-label="CoovantaOS help"
          className="w-[min(390px,calc(100vw-32px))] overflow-hidden rounded-2xl p-0 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3 bg-slate-950 p-5 text-white">
            <div>
              <p className="text-xs font-medium text-emerald-300">
                COOVANTAOS HELP
              </p>
              <h2 className="mt-1 text-lg font-semibold">
                Hello. How can we help?
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                Choose a question for an instant answer.
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close help"
              onClick={() => setOpen(false)}
              className="shrink-0 text-white hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="max-h-[min(55dvh,440px)] overflow-y-auto px-5">
            <p className="pt-4 text-xs text-muted-foreground">
              Quick answers · Automated help
            </p>
            <Accordion type="single" collapsible>
              {questions.map(({ question, answer }, index) => (
                <AccordionItem key={question} value={String(index)}>
                  <AccordionTrigger>{question}</AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                    {answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
          <div className="flex items-center justify-between gap-3 border-t bg-muted/30 px-5 py-4 text-sm">
            <span className="text-muted-foreground">Need more help?</span>
            <Link
              href="/contact"
              onClick={() => setOpen(false)}
              className="font-semibold text-emerald-800 underline underline-offset-4"
            >
              Contact our team
            </Link>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
