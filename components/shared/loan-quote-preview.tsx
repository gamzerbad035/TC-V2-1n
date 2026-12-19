import { productQuote, type ProductTerms } from "@/lib/loan-quote";
import { memberMoney as money } from "@/lib/member-dashboard";
export function LoanQuotePreview({
  terms,
  principal,
  months,
  example = false,
}: {
  terms: ProductTerms;
  principal: number;
  months: number;
  example?: boolean;
}) {
  let q;
  try {
    q = productQuote(principal, terms, months);
  } catch {
    return (
      <p role="status" className="text-sm text-amber-800">
        Enter a valid amount, annual rate and term to see repayments.
      </p>
    );
  }
  return (
    <section className="min-w-0 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-sm text-[#062363]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {example ? "Example repayment" : "Your repayment estimate"}
        </h3>
        <span className="rounded-full bg-white px-3 py-1 text-xs">
          {q.method === "flat" ? "Flat rate" : "Reducing balance"} ·{" "}
          {q.annualRate}% per year
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          ["Amount received", money(principal)],
          ["Interest over " + months + " months", money(q.totalInterest)],
          ["One-time fee (" + q.feeRate + "%)", money(q.feeAmount)],
          ["Total repayment", money(q.totalAmount)],
          [
            months === 1 ? "Single payment" : "Monthly payment",
            money(q.monthlyPayment),
          ],
          ...(months > 1 ? [["Final payment", money(q.finalPayment)]] : []),
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-slate-600">{k}</dt>
            <dd className="mt-1 font-semibold tabular-nums [overflow-wrap:anywhere]">
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs leading-5 text-slate-600">
        {q.method === "flat"
          ? "Interest uses the original principal for the term."
          : "Interest uses the outstanding principal each month."}{" "}
        {q.feeAmount > 0
          ? "The fee is spread across repayments and earns no interest."
          : ""}{" "}
        The final payment includes rounding.
      </p>
      <details className="mt-3">
        <summary className="cursor-pointer font-medium text-blue-700">
          Monthly schedule · {months} {months === 1 ? "payment" : "payments"}
        </summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-lg bg-white">
          <table className="w-full whitespace-nowrap text-right text-xs tabular-nums">
            <thead className="sticky top-0 bg-slate-100">
              <tr>
                {[
                  "Month",
                  "Principal",
                  "Interest",
                  "Fee",
                  "Payment",
                  "Remaining",
                ].map((k) => (
                  <th className="p-2" key={k}>
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {q.schedule.map((r) => (
                <tr key={r.installmentNumber} className="border-t">
                  <th className="p-2">{r.installmentNumber}</th>
                  {[
                    r.principalAmount,
                    r.interestAmount,
                    r.feeAmount,
                    r.totalAmount,
                    r.balance,
                  ].map((v, i) => (
                    <td className="p-2" key={i}>
                      {money(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
