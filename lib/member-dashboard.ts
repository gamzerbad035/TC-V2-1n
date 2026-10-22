export function memberMoney(value: unknown) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(Number(value))
  )
    return "Unavailable";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(value));
}
export function loanIsPayable(status: string) {
  return ["active", "disbursed", "defaulted"].includes(status);
}
export function memberStatusLabel(status: string) {
  return (
    (
      {
        active: "Active membership",
        approved: "Approved membership",
        pending: "Awaiting approval",
        suspended: "Membership suspended",
      } as Record<string, string>
    )[status] || "Membership"
  );
}
