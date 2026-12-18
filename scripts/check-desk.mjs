// Check API capability only. Never read, store or print incoming messages.
if (
  process.env.VERCEL_ENV === "production" &&
  process.env.SUPPORT_DESK_HOST &&
  process.env.RESEND_RECEIVING_API_KEY
) {
  try {
    const key = process.env.RESEND_RECEIVING_API_KEY.trim();
    if (!key) throw Error();
    const r = await fetch("https://api.resend.com/emails/receiving?limit=1", {
      headers: { Authorization: "Bearer " + key },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    console.info("Support receiving access HTTP", r.status);
    await r.body?.cancel();
  } catch {
    console.warn("Support receiving check unavailable");
  }
}
