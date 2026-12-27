export const accounts = {
  bank: "External bank",
  shares: "Share capital",
  dues: "Member contributions",
  welfare: "Welfare fund",
  income: "Operating income",
  expense: "Operating expense",
  allocation: "Surplus allocated",
  payable: "Dividends payable",
};
export type Account = keyof typeof accounts;
export const names = {
  price: "Set share price",
  issue: "Record shares",
  cycle: "Open contribution month",
  receipt: "Record contribution",
  consent: "Authorise payroll",
  revoke: "Revoke authorisation",
  payroll: "Match payroll receipt",
  gift: "Record welfare contribution",
  claim: "Request support",
  accept: "Approve claim",
  decline: "Decline claim",
  settle: "Record welfare payment",
  income: "Record income",
  expense: "Record expense",
  reverse: "Reverse entry",
  meeting: "Schedule AGM",
  open: "Open voting",
  attend: "Check in",
  vote: "Cast vote",
  close: "Close AGM",
  cancel: "Cancel AGM",
  proposal: "Propose dividend",
  dividend: "Record dividend payment",
};
export type Action = keyof typeof names;
export const entries: Record<Action, string> = {
  price: "Share price set",
  issue: "Shares issued",
  cycle: "Monthly contribution set",
  receipt: "Contribution received",
  consent: "Payroll authorised",
  revoke: "Payroll authorisation revoked",
  payroll: "Payroll receipt matched",
  gift: "Welfare contribution received",
  claim: "Support requested",
  accept: "Claim approved",
  decline: "Claim declined",
  settle: "Welfare payment recorded",
  income: "Income received",
  expense: "Expense paid",
  reverse: "Entry reversed",
  meeting: "AGM scheduled",
  open: "Voting opened",
  attend: "Attendance recorded",
  vote: "Vote cast",
  close: "AGM closed",
  cancel: "AGM cancelled",
  proposal: "Dividend proposed",
  dividend: "Dividend payment recorded",
};
export type Role = "member" | "owner";
export type Person = {
  id: string;
  name: string;
  code: string;
  active: boolean;
};
export type Item = {
  id: string;
  label: string;
  amount: number;
  date: string;
  note: string;
  ref: string;
  member: string;
  parent: string;
  kind: Action;
  debit?: Account;
  credit?: Account;
  seq: number;
};
export type Due = {
  id: string;
  month: string;
  member: string;
  amount: number;
  balance: number;
  authorised: boolean;
  payroll: number;
};
export type Claim = {
  id: string;
  member: string;
  amount: number;
  reason: string;
  date: string;
  status: "Pending" | "Approved" | "Declined" | "Paid";
  decision: string;
};
export type Allocation = { member: string; amount: number; paid: boolean };
export type Meeting = {
  id: string;
  title: string;
  date: string;
  venue: string;
  agenda: string;
  quorum: number;
  threshold: number;
  eligible: number;
  attended: number;
  cast: number;
  yes: number;
  no: number;
  abstain: number;
  minutes: string;
  phase: "Scheduled" | "Open" | "Passed" | "Failed" | "No quorum" | "Cancelled";
  checked: boolean;
  myVote: string;
  canAttend: boolean;
  distribution: number;
  basis: string;
  allocations: Allocation[];
};
export function advancedOperation(kind: unknown) {
  return (
    typeof kind === "string" &&
    ["consent", "payroll", "gift", "claim", "meeting", "proposal"].includes(
      kind,
    )
  );
}
export type Snapshot = {
  advanced?: boolean;
  role: Role;
  mode: "live" | "test";
  version: number;
  people: Person[];
  unit: number;
  shares: { member: string; units: number; amount: number }[];
  dues: Due[];
  claims: Claim[];
  meetings: Meeting[];
  history: Item[];
  balances: Record<Account, number> | null;
  available: number;
  surplus: number;
  legacy: number;
};
export function money(kobo: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(kobo / 100);
}
export function dateLabel(input: string) {
  return new Date(input).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  });
}
