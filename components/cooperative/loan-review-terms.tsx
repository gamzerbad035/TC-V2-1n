type Terms = {
  loan_amount: number;
  interest_rate: number;
  duration_months: number;
  total_amount?: number | null;
  monthly_payment?: number | null;
};
export function LoanReviewTerms({ loan }: { loan: Terms }) {
  const money = (value: number | null | undefined) =>
    typeof value === "number" && Number.isFinite(value)
      ? new Intl.NumberFormat("en-NG", {
          style: "currency",
          currency: "NGN",
          minimumFractionDigits: 2,
        }).format(value)
      : "Unavailable";
  return (
    <div className="space-y-4">
      <dl className="grid gap-5 rounded-xl border bg-card p-5 sm:grid-cols-2">
        {[
          ["Principal", money(loan.loan_amount)],
          ["Recorded interest rate", `${loan.interest_rate}% per year`],
          ["Duration", `${loan.duration_months} months`],
          ["Total repayment", money(loan.total_amount)],
          ["Monthly repayment", money(loan.monthly_payment)],
          [
            "Total interest",
            money(
              loan.total_amount == null
                ? undefined
                : loan.total_amount - loan.loan_amount,
            ),
          ],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        These are the terms recorded when the member applied. Changing a loan
        product’s rate applies to future applications.
      </p>
    </div>
  );
}
