// Hosted providers may redirect via GET or form POST. Never trust a browser payment result.
function back(req: Request) {
  const params = new URL(req.url).searchParams;
  const scope = params.get("scope"),
    ref =
      params.get("checkout") ||
      params.get("tx_ref") ||
      params.get("paymentReference") ||
      "";
  const dest =
    scope === "member"
      ? "/member/wallet?"
      : scope === "sandbox"
        ? "/settings?tab=payment&"
        : "/wallet?";
  return new Response(null, {
    status: 303,
    headers: {
      Location: dest + (/^CV[A-F0-9]{32}$/.test(ref) ? "checkout=" + ref : ""),
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
export { back as GET, back as POST };
