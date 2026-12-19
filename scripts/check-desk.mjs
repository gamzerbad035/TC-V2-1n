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

// Confirm the dedicated ticket credential can reach the inbox API without reading any messages.
if (
  process.env.VERCEL_ENV === "production" &&
  process.env.RESEND_TICKET_API_KEY
) {
  try {
    const response = await fetch("https://api.resend.com/inboxes?limit=1", {
      headers: {
        Authorization: "Bearer " + process.env.RESEND_TICKET_API_KEY.trim(),
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    console.info("Ticket inbox access HTTP", response.status);
    await response.body?.cancel();
  } catch {
    console.warn("Ticket inbox access unavailable");
  }
}
