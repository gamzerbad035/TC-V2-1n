// The original database functions still return catalogue wording for some limits.
export function loanMessage(message: string) {
  return message
    .replaceAll("loan product", "loan type")
    .replaceAll("The product minimum", "The minimum loan amount")
    .replaceAll("the product range", "the allowed repayment period")
    .replaceAll("for this product", "for this loan type")
    .replaceAll("Refresh the product", "Refresh the loan terms");
}
