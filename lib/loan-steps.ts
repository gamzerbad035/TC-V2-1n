export function loanFilter(value: string | null) {
  switch (value) {
    case "applications":
      return "Applications";
    case "funding":
      return "Offers & funding";
    case "active":
      return "Active";
    default:
      return "All";
  }
}
export function loanNextStep(stage: string, owner: boolean) {
  const instructions: Record<string, [string, string]> = {
    Guarantors: [
      "Wait for the required guarantors to respond before assessment.",
      "Your guarantors need to respond in My loans.",
    ],
    "Guarantee declined": [
      "Review the declined guarantee before making a decision.",
      "A guarantor declined. Contact your cooperative about the application.",
    ],
    Assessment: [
      "Review eligibility, existing obligations and affordability. Record the assessment.",
      "Your cooperative is assessing your application.",
    ],
    Committee: [
      "Review the assessment and record the decision under your approval rules.",
      "The assessment is complete. Your cooperative will record a decision.",
    ],
    Offer: [
      "The member must accept the offer before funding can be authorised.",
      "Review the total cost and proposed instalments. Accept or decline the offer.",
    ],
    Authorisation: [
      "Verify funding details and record authorisation. This step does not transfer funds.",
      "You accepted the offer. Your cooperative must authorise funding.",
    ],
    "Ready to fund": [
      "Check the borrower, principal and wallet before confirming the transfer.",
      "Funding is authorised. Check your wallet once the cooperative releases the funds.",
    ],
    Active: [
      "Check upcoming instalments and reconcile payments against the statement.",
      "Check the next due date and any automatic payment instructions before paying.",
    ],
    Overdue: [
      "Check missed instalments and payment history before contacting the member.",
      "Review the overdue amount and contact your cooperative if you need a revised schedule.",
    ],
    Rescheduling: [
      "Await the member’s response to the proposed repayment dates.",
      "Compare the proposed dates with your current schedule before responding.",
    ],
    Cleared: [
      "The loan is settled. Download the statement for your records.",
      "The loan is settled. Download your statement for your records.",
    ],
    Rejected: [
      "Review the recorded decision and reason.",
      "Read the decision and contact your cooperative if you need clarification.",
    ],
    Declined: [
      "The member declined the offer. No funding is due.",
      "You declined this offer. No funding is due.",
    ],
  };
  return (
    instructions[stage]?.[owner ? 0 : 1] ??
    (owner
      ? "Verify the loan record, schedule and authorisation before proceeding."
      : "Contact your cooperative to verify this record before making a payment.")
  );
}
