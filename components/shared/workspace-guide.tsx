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

type Step = [string, string, string, typeof Compass, "advanced"?];
const cooperative: Step[] = [
  ["Set up your cooperative",
    "Check the registered name and portal address. Update notification contacts under Contact. Ask Account support for corrections to protected details. Review Security before inviting anyone.",
    "/settings", Compass],
  ["Connect a payment provider",
    "Open Payment as the owner. Choose Paystack, Flutterwave, Monnify or Interswitch. Use the cooperative’s merchant credentials. Without keys, request managed setup here. After Administrative approval a live connection is required to enrol members. Your subscription is billed separately.",
    "/settings?tab=payment", Wallet],
  ["Test and enable deposits",
    "For a new Paystack connection, use matching keys and enable checkout. Copy the webhook URL into the same merchant’s dashboard. Test keys switch all wallets to simulation. For the other providers, test in Sandbox, then save and enable Live separately.",
    "/settings?tab=payment", Wallet],
  ["Invite members","Copy your registration link and send it to prospective members. An invitation never grants automatic approval.","/invitations",Users],
  ["Approve membership","Open the full application. Check the profile photograph and government ID, confirm the bank details and compare the date of birth. New applicants verify their email and phone before submission. Approval records manual identity verification.","/membership-approvals",Users],
  ["Review KYC","Use this queue for renewals and existing members who need a manual check. Check a member profile for a completed decision.","/identity-reviews",Users],
  ["Track virtual accounts","Check unresolved requests against Paystack before advising a retry. A member should only use a confirmed personal number.","/deposit-requests",Wallet],
  ["Invite a group or import history",
    "Paste up to 20 email addresses into Invite members. Each applicant receives a unique ID automatically. Use Import records for historical figures against existing IDs.",
    "/members", Users],
  ["Check a member deposit",
    "Ask the member to use My Wallet → Fund Wallet. Find the verified deposit by reference or member ID. Check fees and the amount credited before recording any further action. Never add a second credit for the same payment.",
    "/deposits", Wallet],
  ["Offer personal deposit numbers",
    "With eligible live Paystack, configure your webhook and enable member requests. Verified members can consent in their wallet. Each assigned number belongs to one member. Pausing new requests leaves existing numbers in place.",
    "/settings?tab=payment", Wallet],
  ["Withdraw operating funds",
    "Open Withdraw and check the mode and merchant. Test balances are simulated. Live payouts use your assigned Paystack balance, including when CoovantaOS manages the connection. Other providers settle separately. Check pending requests before starting another.",
    "/wallet", Wallet],
  ["Match a shared bank transfer",
    "Only use this route if you have a shared Paystack account. Match the verified receipt, payer, amount and reference. Assign it once to the correct member or operating funds. Leave uncertain receipts unassigned. A screenshot alone is insufficient.",
    "/wallet#receipts", Wallet],
  ["Set up savings",
    "Open Programmes, define contribution amounts, dates and release rules, then publish. Check Enrolments for contributions. For a personal withdrawal, review the request and release approved funds from Ready for release. Programme approval credits the wallet immediately.",
    "/member-savings", PiggyBank],
  ["Set loan rules and review applications",
    "Review Policies under Settings, then open Lending rules. Set the eligible amount, term and cost. Review savings, identity requirements and guarantors before following the approval stages. Confirm funding separately and track the agreed schedule.",
    "/loans", Landmark,"advanced"],
  ["Track repayments",
    "Open the loan to review balances, instalments and arrears. Match repayments to the correct loan. Use automatic deductions only with recorded authorisation and an agreed schedule. Investigate a missing entry before repeating it.",
    "/loans", Landmark],
  ["Manage shares and contributions",
    "Record paid shares against the right member. Review compulsory contributions by period. On Standard or Premium, reconcile approved payroll and review welfare claims.",
    "/operations", Landmark],
  ["Prepare dividends and an AGM",
    "Reconcile the accounts and review the proposed surplus allocation. Confirm eligible members and the voting window before opening the meeting. Check attendance, close voting and review the result before acting on a resolution.",
    "/operations", Landmark,"advanced"],
  ["Handle requests and messages",
    "Use Member services for requests. Review the member’s details before recording a decision. Check Inbox for notices, Member conversations for direct enquiries and Account support for platform issues.",
    "/applications", Users],
  ["Review your plan",
    "Check your term, limits and renewal date. Review the total and billing period before checkout. Confirm the new status after payment. If it stays pending, retain the reference and contact support before paying again.",
    "/subscription", Compass],
  ["Delegate staff access",
    "Assign only the duties each colleague needs. Ask them to use their own staff sign-in. Review Staff monitoring and Activity history after changes. Suspend access when a colleague leaves.",
    "/staff", Users],
  ["Send notices",
    "Use Announcements for a general update. For SMS, review recipients, units and message length first. Keep passwords, identity documents and account secrets out of messages.",
    "/broadcasts", Compass],
  ["Reconcile your reports",
    "Choose a period and compare deposits, member activity and loans. Check whether a figure is a current balance or activity during the period. Compare exports with transaction references and your provider’s settlements.",
    "/reports", ChartColumn],
  ["Organise branches",
    "Create a branch and assign the relevant members. Check the branch roster before using it for reporting. Review branding and integration settings with the owner before making changes.",
    "/premium", Landmark],
];
const member: Step[] = [
  ["Check your membership",
    "Confirm the cooperative name, member ID, email and phone. Your passport photo becomes your profile picture. If a new check is needed, submit a selfie, photo ID and date of birth. Saved details are read-only. Check your verification status in Overview or My profile.",
    "/member/profile", Users],
  ["Fund your wallet",
    "Choose Fund Wallet, select an available provider and enter at least ₦100. Complete checkout once and return to your wallet. Your deposit is linked to your membership. Check the verified credit and any fees before spending.",
    "/member/wallet?fund=1", Wallet],
  ["Generate Account Number",
    "After approval, open Wallet, confirm consent and select Generate Account Number. If Paystack cannot match your details, follow the instructions to verify a separate deposit email. Your sign-in stays the same. Some Paystack merchants require an extra bank check. Review the BVN consent in Wallet before continuing. You can use Fund Wallet instead. Confirm the name before transferring. This number is for repeated wallet deposits.",
    "/member/wallet", Wallet],
  ["Pay by bank transfer",
    "If checkout offers transfer, use its exact amount and temporary details before expiry. Never reuse them. For repeat transfers, use only the personal number displayed in your own wallet.",
    "/member/wallet", Wallet],
  ["Find a missing payment",
    "If debited, avoid paying again. For a transfer to your wallet number, check the beneficiary bank and last four digits, then choose Refresh deposits beside your virtual account in Wallet. For checkout, use Check payment. If still missing, send Live help the date, amount, provider and reference. Never share a password, PIN or one-time code.",
    "/member/wallet", Compass],
  ["Start saving",
    "Choose a personal goal or join a cooperative programme. Read the minimum, schedule and withdrawal conditions. Fund your wallet first, then contribute to the selected goal. Check that the savings balance changed.",
    "/member/savings", PiggyBank],
  ["Request a withdrawal",
    "Open the savings record, check the amount available and submit a request if eligible. Follow its status. Some approvals require a separate release to your wallet. Confirm the wallet credit before using the funds.",
    "/member/savings", PiggyBank],
  ["Apply for a loan",
    "Review eligibility, interest, fees, total repayment and instalment dates. Complete any identity and guarantor steps. Submit once and follow the decision. Check your wallet after disbursement.",
    "/member/loans", Landmark,"advanced"],
  ["Repay a loan",
    "Open the active loan and check the next amount due. Review scheduled deductions before paying manually. Funding your wallet alone is a deposit. Confirm the repayment against your loan balance.",
    "/member/loans", Landmark],
  ["Review shares and contributions",
    "Check shares and contributions by period. On Standard or Premium, review payroll consent and follow welfare requests.",
    "/member/operations", Users],
  ["Participate in an AGM",
    "Open the meeting, check in if eligible and read the motion. Review your choice before submitting a vote during the voting window. Check the published decision when available.",
    "/member/operations", Users,"advanced"],
  ["Use cooperative services",
    "Review an offer and its terms before applying. Follow your request in Applications. Check My loans for loan decisions and repayment schedules.",
    "/member/services", Compass],
  ["Contact your cooperative",
    "Describe what happened and when. Include a transaction reference where relevant. Keep login and banking details private. Reopen this guide anytime from the question mark.",
    "/member/live-support", Compass],
];
const plus = new Set(["/reports", "/staff", "/staff-monitoring", "/broadcasts", "/sms"]);
const tips: Record<string, [string, string, string]> = {
  "/invitations":["Invite members","Share your registration link and check new applications.","/membership-approvals"],
  "/membership-approvals":["Membership approvals","Check documents and the full application together before deciding.","/members"],
  "/identity-reviews":["Identity reviews","Review each submission against the member record.","/members"],
  "/deposit-requests":["Virtual accounts","Review incomplete requests and confirm the connected merchant.","/settings?tab=payment"],
  "/monthly-summary":["Monthly summary","Compare posted activity for a calendar month.","/deposits"],
  "/premium": ["Premium tools", "Review branches and membership assignments before running a branch report.", "/members"],
  "/members": [
    "Members",
    "Review applications for membership here. Check an active member’s wallet credits in Member transactions.",
    "/deposits",
  ],
  "/members/new": [
    "Invite members",
    "Share the registration link or send invitations by email. Open Membership approvals to review completed applications.",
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
    "Manage your profile, policies and security. Open Payment to connect checkout. Shared bank transfers are optional.",
    "/wallet",
  ],
  "/member/profile": [
    "My profile",
    "Fill each missing field once. Check all details before saving, then follow the identity check here.",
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
  basic,
  premium,
}: {
  role: "member" | "cooperative";
  account?: string;
  home: boolean;
  path: string;
  basic?:boolean;
  paid?: boolean;
  premium?: boolean;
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
  const allowed = (url: string) => (!plus.has(url) || paid) && (url !== "/premium" || premium);
  const steps = (role==="member"?member:cooperative).filter(([, ,url,,tier])=>allowed(url)&&(tier!=="advanced"||paid))
  if(basic&&role==="cooperative")steps.push(["Monthly financial summary","Choose a month to see completed deposits, loan repayments and savings activity.","/monthly-summary",ChartColumn])
  const pages: Step[] = !home && tip && (paid||!["/operations","/member/operations"].includes(route)) && allowed(tip[2]) ? [[...tip, Compass], ...steps] : steps;
  const index = step < pages.length ? step : 0;
  const [title, body, target, Icon] = pages[index];
  const topic = target.split(/[?#]/)[0];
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
        title="Quick Guide"
        aria-label="Quick Guide"
        onClick={() => {
          go(0);
          show(true);
        }}
        className="grid size-9 shrink-0 place-items-center rounded-full text-[#062363] hover:bg-blue-50"
      >
        <CircleHelp size={19} />
      </button>
      <Dialog open={open} onOpenChange={(v) => !v && close()}>
        <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-0 overflow-y-auto rounded-3xl border-0 p-0 text-[#062363]">
          <div className="bg-blue-50 px-6 pt-6 pb-5 sm:px-8">
            <div className="mb-6 flex items-center gap-2 text-xs font-semibold">
              <img src="/coovantaos-mark.png" width={28} height={28} alt="" />
              CoovantaOS · Quick Guide · {role === "member" ? "Member" : "Cooperative"}
            </div>
            <div className="flex items-center justify-between">
              <span className="rounded-2xl bg-white p-3 text-blue-700 shadow-sm">
                <Icon size={27} />
              </span>
              <span className="text-xs font-medium text-slate-600">
                Step {index + 1} of {pages.length}
              </span>
            </div>
            <div className="mt-5 flex gap-1">
              {pages.map(([name], i) => (
                <div
                  key={i + name}
                  className={
                    "h-1 flex-1 rounded " +
                    (i <= index ? "bg-blue-600" : "bg-blue-200")
                  }
                />
              ))}
            </div>
          </div>
          <div aria-live="polite" className="min-w-0 p-6 sm:p-8">
            <label className="mb-5 block text-xs font-medium text-slate-600">
              Jump to a topic
              <select className="mt-2 block w-full min-w-0 max-w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#062363]"
                value={index} onChange={e => go(Number(e.target.value))}>
                {pages.map(([name], i) => <option key={i} value={i}>{i + 1}. {name}</option>)}
              </select>
            </label>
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
                Go to {target.includes("tab=payment") ? "Payment settings" : target.includes("fund=1") ? "Fund Wallet" : tips[topic]?.[0] || "overview"} <ArrowRight size={15} />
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
            {index > 0 && (
              <Button variant="outline" onClick={() => go(index - 1)}>
                Back
              </Button>
            )}
            <Button
              className="bg-[#0055e7] text-white"
              onClick={() =>
                index + 1 === pages.length ? close() : go(index + 1)
              }
            >
              {index + 1 === pages.length ? "Finish" : "Next"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
