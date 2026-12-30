// Local identifiers are never bank accounts. Use provider-verified checkout.
export function POST() {
  return Response.json({
    error: "Bulk account generation has been retired. Connect a provider in Settings → Payment. Members can then use Fund Wallet.",
  }, { status: 410 });
}
