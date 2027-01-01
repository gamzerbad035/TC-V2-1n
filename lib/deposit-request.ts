const stages = {
  customer:
    "Ask the cooperative to check the payment connection and registered customer details.",
  ownership:
    "Ask the cooperative to confirm the customer belongs to this membership before retrying.",
  list: "Ask the cooperative to confirm the merchant can list dedicated accounts.",
  validation:
    "Paystack requires a separate customer check. Use the provider’s secure process. Never send ID documents in chat.",
  issue: "Ask the cooperative to confirm eligibility for dedicated accounts.",
  confirm:
    "Check the existing assignment with support before requesting another number.",
  save: "The assignment could not be saved. Confirm its status with support before transferring.",
};
export function depositRequest(
  row: {
    account_number?: string | null;
    lease_until?: string | null;
    request_stage?: string | null;
    consent_at?: string;
    result_at?: string | null;
  },
  issued = !!row.account_number,
) {
  const busy = Date.parse(row.lease_until || "") > Date.now();
  const stage = row.request_stage;
  return {
    state: issued ? "Issued" : busy ? "Processing" : "Needs review",
    at: busy ? row.consent_at : row.result_at || row.consent_at,
    message: issued
      ? "The member can check their own wallet."
      : busy
        ? "Check back in a few minutes. Do not submit another request."
        : stage && Object.hasOwn(stages, stage)
          ? stages[stage as keyof typeof stages]
          : "No number confirmed. Check the customer and any existing provider assignment before retrying.",
  };
}
