"use client";
import { useState, useEffect } from "react";
import {
  CircleHelp,
  Wallet,
  Users,
  Landmark,
  ChartColumn,
  ArrowRight,
  Compass,
  PiggyBank,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import Link from "@/components/shared/navigation-link";

type Step = [string, string, string, typeof Compass];
const cooperative: Step[] = [
  [
    "Start with your members",
    "Share your registration link, then open Members to review profiles and approve eligible applicants.",
    "/members",
    Users,
  ],
  [
    "Match a bank transfer",
    "Open the cooperative wallet. Match a verified receipt to the member’s reference before assigning it. Check Member transactions for the credit.",
    "/wallet",
    Wallet,
  ],
  [
    "Set up savings",
    "Publish a savings programme. Members can enrol and contribute from their wallets. Under Member savings, check Enrolments to see who has joined.",
    "/savings-programs",
    PiggyBank,
  ],
  [
    "Manage lending",
    "Set lending rules, review applications and guarantors, then track funding and repayment in Loan management.",
    "/loans",
    Landmark,
  ],
  [
    "Review your records",
    "Choose a reporting period, compare deposits with repayments and export records for reconciliation.",
    "/reports",
    ChartColumn,
  ],
];
const member: Step[] = [
  [
    "Check your membership",
    "Review your contact details and membership status. Your cooperative uses this profile to assess requests.",
    "/profile",
    Users,
  ],
  [
    "Fund your wallet",
    "Choose Fund wallet for checkout. For a transfer to the cooperative’s receiving account, share the payment reference with your cooperative so it can match the receipt.",
    "/wallet",
    Wallet,
  ],
  [
    "Save towards a goal",
    "Create a personal savings goal or join a programme offered by your cooperative. Check the withdrawal terms before contributing.",
    "/savings",
    PiggyBank,
  ],
  [
    "Apply and track progress",
    "Open My loans to check the terms and repayment estimate, apply and follow the decision.",
    "/loans",
    Landmark,
  ],
];
const tips: Record<string, [string, string, string]> = {
  "/members": [
    "Members",
    "Review applications for membership here. Check an active member’s wallet credits in Member transactions.",
    "/deposits",
  ],
  "/members/new": [
    "Add a member",
    "Check contact details before creating the profile. Return to Members to track its status.",
    "/members",
  ],
  "/inbox": [
    "Inbox",
    "Read account notices here. Open member conversations to reply to a member directly.",
    "/live-support",
  ],
  "/support": [
    "Account support",
    "Contact CoovantaOS about your account. Use member conversations for questions from your members.",
    "/live-support",
  ],
  "/live-support": [
    "Member conversations",
    "Reply to your members here. For help with the platform, contact account support.",
    "/support",
  ],
  "/applications": [
    "Member services",
    "Set up services and review member requests. Members can follow decisions in Applications.",
    "/members",
  ],
  "/enrollments": [
    "Enrolments",
    "See who has joined each savings programme and check contributions against its terms.",
    "/savings-programs",
  ],
  "/deposits": [
    "Member transactions",
    "Search by reference or member ID. If a bank transfer is missing, check unassigned receipts in the cooperative wallet.",
    "/wallet#receipts",
  ],
  "/wallet": [
    "Cooperative wallet",
    "Use the operating balance for cooperative payments. Only assign verified receipts after matching the payer and reference.",
    "/deposits",
  ],
  "/withdrawal-requests": [
    "Personal withdrawals",
    "Check the goal, balance and reason. Approval keeps funds reserved. Open Ready for release to confirm the wallet transfer.",
    "/member-savings",
  ],
  "/loans": [
    "Loan management",
    "Use Lending rules to open applications. Review each request and its guarantors before a decision. Funding and repayment are separate steps.",
    "/reports",
  ],
  "/operations": [
    "Cooperative operations",
    "Record paid shares and compulsory contributions, review welfare claims and reconcile authorised payroll receipts. Propose dividend allocations before opening an AGM vote.",
    "/member-savings",
  ],
  "/member/operations": [
    "My cooperative",
    "Check your shares and monthly contributions. Review payroll consent for each month, request welfare support or check in and vote at an AGM.",
    "/member/dashboard",
  ],
  "/member-savings": [
    "Member savings",
    "Use Programmes and Enrolments for shared savings. Review personal requests, then release approved funds to the member wallet. Programme approval credits the wallet immediately.",
    "/withdrawal-requests",
  ],
  "/savings-programs": [
    "Savings programmes",
    "Check amounts, dates and release rules before opening a programme to members.",
    "/enrollments",
  ],
  "/savings-requests": [
    "Programme withdrawals",
    "Check the programme rules before approving a withdrawal. Approved funds return to the member’s wallet.",
    "/enrollments",
  ],
  "/reports": [
    "Reports",
    "The period applies to registration, loan creation and transaction dates. Current balances are labelled separately.",
    "/deposits",
  ],
  "/broadcasts": [
    "Announcements",
    "Publish a notice for members. Use SMS for individual member reminders.",
    "/sms",
  ],
  "/sms": [
    "SMS messages",
    "Check recipients, message length and available units before sending a member notice.",
    "/members",
  ],
  "/staff": [
    "Staff & roles",
    "Give each staff member only the duties they need. Check team activity in Staff monitoring.",
    "/staff-monitoring",
  ],
  "/staff-monitoring": [
    "Staff monitoring",
    "Review staff actions and revisit assigned permissions in Staff & roles.",
    "/staff",
  ],
  "/audit-logs": [
    "Activity history",
    "Use dates and actions to trace changes. Find financial entries in Member transactions.",
    "/deposits",
  ],
  "/subscription": [
    "Subscription",
    "Check your renewal date and included features before choosing a plan.",
    "/settings",
  ],
  "/settings": [
    "Settings",
    "Manage your profile, policies and security. Open Payment to configure checkout and the receiving account.",
    "/wallet",
  ],
  "/member/profile": [
    "My profile",
    "Keep your contact details current and complete any requested verification.",
    "/member/dashboard",
  ],
  "/member/wallet": [
    "My wallet",
    "Check the amount, reference and status of a payment before retrying. Share the reference with support if you need help.",
    "/member/live-support",
  ],
  "/member/savings": [
    "Savings",
    "Use Join a programme for cooperative savings or Personal goals for your own targets. Check the lock and withdrawal conditions before moving money from your wallet.",
    "/member/wallet",
  ],
  "/member/loans": [
    "Loans",
    "Review your outstanding balance and payment schedule. Check available wallet funds before repaying.",
    "/member/wallet",
  ],
  "/member/services": [
    "Cooperative offers",
    "Compare services and savings programmes. Track submitted requests in Applications.",
    "/member/applications",
  ],
  "/member/applications": [
    "Applications",
    "Follow each decision here. Check Loans for the repayment details of an active loan.",
    "/member/loans",
  ],
  "/member/live-support": [
    "Live help",
    "Share the date and reference of the transaction you need help with. Keep passwords and verification codes private.",
    "/member/wallet",
  ],
};
const dismissed = new Set<string>();
export function WorkspaceGuide({
  role,
  account,
  home,
  path,
  paid,
}: {
  role: "member" | "cooperative";
  account?: string;
  home: boolean;
  path: string;
  paid?: boolean;
}) {
  const [open, show] = useState(false),
    [step, go] = useState(0);
  const key = "coovanta:guide:1:" + role + ":" + account;
  useEffect(() => {
    if (!home || !account || dismissed.has(key)) return;
    try {
      if (localStorage.getItem(key)) return;
    } catch {}
    document.documentElement.dataset.workspaceTour = "open";
    show(true);
    return () => {
      delete document.documentElement.dataset.workspaceTour;
    };
  }, [key, home, account]);
  const prefix = role === "member" ? "" : "/auth/cooperative";
  const route = path.slice(prefix.length);
  const tip =
    tips[route] ||
    tips[
      route
        .split("/")
        .slice(0, role === "member" ? 3 : 2)
        .join("/")
    ];
  const steps: Step[] =
    role === "member" ? member : paid ? cooperative : cooperative.slice(0, -1);
  const pages: Step[] = !home && tip ? [[...tip, Compass], ...steps] : steps;
  const [title, body, target, Icon] = pages[step] || pages[0];
  function close() {
    show(false);
    delete document.documentElement.dataset.workspaceTour;
    if (home && account) {
      dismissed.add(key);
      try {
        localStorage.setItem(key, "done");
      } catch {}
    }
  }
  return (
    <>
      <button
        type="button"
        title="Workspace guide"
        aria-label="Workspace guide"
        onClick={() => {
          go(0);
          show(true);
        }}
        className="grid size-9 shrink-0 place-items-center rounded-full text-[#062363] hover:bg-blue-50"
      >
        <CircleHelp size={19} />
      </button>
      <Dialog open={open} onOpenChange={(v) => !v && close()}>
        <DialogContent className="max-h-[90dvh] gap-0 overflow-y-auto rounded-3xl border-0 p-0 text-[#062363]">
          <div className="bg-blue-50 px-6 pt-6 pb-5 sm:px-8">
            <div className="mb-6 flex items-center gap-2 text-xs font-semibold">
              <img src="/coovantaos-mark.png" width={28} height={28} alt="" />
              CoovantaOS · {role === "member" ? "Member" : "Cooperative"} guide
            </div>
            <div className="flex items-center justify-between">
              <span className="rounded-2xl bg-white p-3 text-blue-700 shadow-sm">
                <Icon size={27} />
              </span>
              <span className="text-xs font-medium text-slate-600">
                Step {step + 1} of {pages.length}
              </span>
            </div>
            <div className="mt-5 flex gap-1">
              {pages.map(([name], i) => (
                <div
                  key={name}
                  className={
                    "h-1 flex-1 rounded " +
                    (i <= step ? "bg-blue-600" : "bg-blue-200")
                  }
                />
              ))}
            </div>
          </div>
          <div aria-live="polite" className="p-6 sm:p-8">
            <DialogTitle className="text-2xl font-semibold tracking-tight">
              {title}
            </DialogTitle>
            <DialogDescription className="mt-3 min-h-20 leading-6 text-slate-600">
              {body}
            </DialogDescription>
            {target !== "/inbox" && (
              <Link
                href={prefix + target}
                onClick={close}
                className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-700"
              >
                Go to {tips[target]?.[0] || "overview"} <ArrowRight size={15} />
              </Link>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t px-5 py-4">
            <Button
              variant="ghost"
              className="mr-auto text-slate-600"
              onClick={close}
            >
              Skip guide
            </Button>
            {step > 0 && (
              <Button variant="outline" onClick={() => go(step - 1)}>
                Back
              </Button>
            )}
            <Button
              className="bg-[#0055e7] text-white"
              onClick={() =>
                step + 1 === pages.length ? close() : go(step + 1)
              }
            >
              {step + 1 === pages.length ? "Finish" : "Next"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
