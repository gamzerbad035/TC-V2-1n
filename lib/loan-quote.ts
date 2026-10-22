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
