export function annualFlatLoanQuote(
  principal: number,
  annualRate: number,
  months: number,
) {
  if (
    !Number.isFinite(principal) ||
    principal <= 0 ||
    principal * 100 > Number.MAX_SAFE_INTEGER ||
    Math.abs(principal * 100 - Math.round(principal * 100)) > 0.000001 ||
    !Number.isFinite(annualRate) ||
    annualRate < 0 ||
    annualRate > 100 ||
    Math.abs(annualRate * 100 - Math.round(annualRate * 100)) > 0.000001 ||
    !Number.isInteger(months) ||
    months < 1 ||
    months > 600
  )
    throw Error("Enter a valid amount, annual interest rate and duration.");
  const principalKobo = BigInt(Math.round(principal * 100));
  const rateBasisPoints = BigInt(Math.round(annualRate * 100));
  const interestKobo =
    (principalKobo * rateBasisPoints * BigInt(months) + BigInt(60000)) /
    BigInt(120000);
  const totalKobo = principalKobo + interestKobo;
  if (totalKobo > BigInt(Number.MAX_SAFE_INTEGER))
    throw Error("Loan quote exceeds the supported amount.");
  const totalInterest = Number(interestKobo) / 100;
  const totalAmount = Number(totalKobo) / 100;
  const monthlyPayment =
    Number((totalKobo + BigInt(Math.floor(months / 2))) / BigInt(months)) / 100;
  return {
    principal,
    annualRate,
    months,
    totalInterest,
    totalAmount,
    monthlyPayment,
  };
}

// Keep every installment in kobo and make the final installment absorb rounding.
export function flatLoanInstallments(
  principal: number,
  totalAmount: number,
  months: number,
) {
  if (
    !Number.isFinite(principal) ||
    !Number.isFinite(totalAmount) ||
    principal <= 0 ||
    totalAmount < principal ||
    !Number.isInteger(months) ||
    months < 1 ||
    months > 600
  )
    throw Error("Invalid loan terms");
  const principalKobo = Math.round(principal * 100);
  const totalKobo = Math.round(totalAmount * 100);
  if (!Number.isSafeInteger(principalKobo) || !Number.isSafeInteger(totalKobo))
    throw Error("Loan schedule exceeds the supported amount.");
  const interestKobo = totalKobo - principalKobo;
  let principalRemaining = principalKobo;
  let interestRemaining = interestKobo;
  const regularPayment = Math.round((principalKobo + interestKobo) / months);
  return Array.from({ length: months }, (_, index) => {
    const final = index === months - 1;
    const payment = final
      ? principalRemaining + interestRemaining
      : Math.min(regularPayment, principalRemaining + interestRemaining);
    let interest = final
      ? interestRemaining
      : Math.min(Math.floor(interestKobo / months), interestRemaining, payment);
    const capital = Math.min(principalRemaining, payment - interest);
    interest = payment - capital;
    principalRemaining -= capital;
    interestRemaining -= interest;
    return {
      installmentNumber: index + 1,
      principalAmount: capital / 100,
      interestAmount: interest / 100,
      totalAmount: payment / 100,
      balance: (principalRemaining + interestRemaining) / 100,
    };
  });
}

export function loanInstallmentDate(start: string, installment: number) {
  const date = new Date(start);
  if (
    !Number.isFinite(date.getTime()) ||
    !Number.isInteger(installment) ||
    installment < 1
  )
    throw Error("Invalid repayment date");
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + installment;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)))
    .toISOString()
    .slice(0, 10);
}

export interface ProductTerms {
  interest_rate: number;
  interest_type?: string | null;
  processing_fee_percent?: number | null;
}
export function productQuote(
  principal: number,
  product: ProductTerms,
  months: number,
) {
  const rate = Number(product.interest_rate),
    method = product.interest_type || "flat",
    feeRate = Number(product.processing_fee_percent ?? 0);
  if (
    !["flat", "fixed", "reducing"].includes(method) ||
    !Number.isFinite(feeRate) ||
    feeRate < 0 ||
    feeRate > 100 ||
    Math.abs(feeRate * 100 - Math.round(feeRate * 100)) > 0.000001
  )
    throw Error("Invalid product terms");
  const base = annualFlatLoanQuote(principal, rate, months);
  const capital = Math.round(principal * 100);
  const fee = Number(
    (BigInt(capital) * BigInt(Math.round(feeRate * 100)) + BigInt(5000)) /
      BigInt(10000),
  );
  if (
    capital < months ||
    !Number.isSafeInteger(Math.round(base.totalAmount * 100) + fee)
  )
    throw Error("Amount outside the supported range");
  const monthlyRate = rate / 1200;
  // Equal monthly instalments. Interest accrues only on the opening principal.
  const reducing = method === "reducing" && rate > 0;
  const regular = reducing
    ? Math.round(
        (capital * monthlyRate) /
          -Math.expm1(-months * Math.log1p(monthlyRate)),
      )
    : Math.round(base.monthlyPayment * 100);
  let remaining = capital;
  let interestTotal = 0,
    feeLeft = fee;
  const flat = flatLoanInstallments(principal, base.totalAmount, months);
  const rows = flat.map((row, i) => {
    const last = i === months - 1;
    const interest = reducing
      ? Number(
          (BigInt(remaining) * BigInt(Math.round(rate * 100)) + BigInt(60000)) /
            BigInt(120000),
        )
      : Math.round(row.interestAmount * 100);
    const paid = reducing
      ? last
        ? remaining
        : Math.max(0, Math.min(remaining, regular - interest))
      : Math.round(row.principalAmount * 100);
    const charge = last ? feeLeft : Math.floor(fee / months);
    remaining -= paid;
    feeLeft -= charge;
    interestTotal += interest;
    return {
      installmentNumber: i + 1,
      principalAmount: paid / 100,
      interestAmount: interest / 100,
      feeAmount: charge / 100,
      totalAmount: (paid + interest + charge) / 100,
      balance: 0,
    };
  });
  let balance = capital + interestTotal + fee;
  const totalAmount = balance / 100;
  for (const row of rows) {
    balance -= Math.round(row.totalAmount * 100);
    row.balance = balance / 100;
  }
  if (
    balance !== 0 ||
    remaining !== 0 ||
    feeLeft !== 0 ||
    rows.some((r) => r.totalAmount <= 0)
  )
    throw Error("Increase the amount or shorten the term.");
  const snapshot = {
    version: 1,
    method: method === "reducing" ? "reducing" : "flat",
    annualRate: rate,
    feeRate,
    feeAmount: fee / 100,
    totalInterest: interestTotal / 100,
    finalPayment: rows[months - 1].totalAmount,
  };
  return {
    principal,
    months,
    ...snapshot,
    totalAmount,
    monthlyPayment: rows[0].totalAmount,
    schedule: rows,
    snapshot,
    reference: [
      principal,
      months,
      snapshot.method,
      rate,
      feeRate,
      totalAmount,
    ].join("/"),
  };
}
