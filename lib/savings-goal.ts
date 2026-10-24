/** Shared personal-goal input rules; cooperative programmes keep their own terms. */
export function savingsDay(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Lagos",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function savingsAmount(value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = String(value).trim();
  if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) && amount > 0 && amount <= 9999999999999.99
    ? amount
    : null;
}
export function normalizeSavingsGoal(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Enter valid savings details.");
  const body = input as Record<string, unknown>;
  const name = body.name ?? body.plan_name;
  const description = body.description ?? "";
  const target = savingsAmount(body.targetAmount ?? body.target_amount);
  const date =
    body.withdrawalDate ?? body.withdrawal_date ?? body.targetDate ?? null;
  const locked = body.lockUntilTarget ?? body.lock_until_target ?? false;
  const automatic = body.autoDebitEnabled ?? body.auto_debit_enabled ?? false;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100)
    throw Error("Enter a goal name of 1 to 100 characters.");
  if (typeof description !== "string" || description.trim().length > 500)
    throw Error("Keep the description within 500 characters.");
  if (target === null)
    throw Error(
      "Enter a positive target amount with at most two decimal places.",
    );
  if (typeof locked !== "boolean" || typeof automatic !== "boolean")
    throw Error("Choose valid savings options.");
  if (automatic)
    throw Error(
      "Create the goal first, then authorize automatic savings from its Auto-debit settings.",
    );
  let withdrawalDate: string | null = null;
  if (date !== null && date !== "") {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))
      throw Error("Choose a valid withdrawal date.");
    const parsed = new Date(date + "T00:00:00Z");
    if (
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date ||
      date < "2000-01-01"
    )
      throw Error("Choose a valid withdrawal date.");
    withdrawalDate = date;
  }
  return {
    plan_name: name.trim(),
    description: description.trim() || null,
    target_amount: target,
    withdrawal_date: withdrawalDate,
    lock_until_target: locked,
  };
}
export function savingsReleaseTerms(locked: boolean, date: string | null) {
  if (locked && date)
    return "Withdrawals are available only after both the target is reached and the withdrawal date arrives.";
  if (locked)
    return "Withdrawals are available only after the target is reached.";
  if (date) return "Withdrawals are available from " + date + ".";
  return "You can move available savings back to your wallet without a target or date lock.";
}
