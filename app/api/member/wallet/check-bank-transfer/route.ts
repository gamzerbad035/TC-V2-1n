import { getMemberSession } from "@/lib/member-auth";
import { allowAuthRequest } from "@/lib/auth-actions";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { createAdminClient } from "@/lib/supabase/server";
import { keyFingerprint } from "@/lib/cooperative-receiving-account";
import { paymentSettings, provider } from "@/lib/cooperative-wallet";
import { checkedBankPayment } from "@/lib/paystack-bank-webhook";

const reply = (message: string, status = 200) =>
  Response.json(
    { message },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
const review = () =>
  reply(
    "We couldn’t confirm this transfer. Keep your receipt and contact your cooperative with the date, amount and reference. Do not pay again.",
    409,
  );
const naira = (n: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(
    n / 100,
  );
const dateInLagos = (time: number) =>
  new Date(time + 3600000).toISOString().slice(0, 10);

// No client-supplied reference, customer, account, member or amount is trusted.
export async function POST(req: Request) {
  if (
    process.env.VERCEL_ENV !== "production" ||
    !req.headers.get("origin") ||
    !hasSameRequestOrigin(req)
  )
    return reply("Use your live member wallet.", 403);
  try {
    const m = await getMemberSession();
    if (!m || m.status !== "active" || m.requirePasswordChange)
      return reply("Sign in as an active member.", 403);
    const org = m.organizationId,
      id = m.memberId,
      db = createAdminClient();
    const { secret_key: key } = await paymentSettings(org);
    if (!key.startsWith("sk_live_"))
      return reply("Only live Paystack transfers can be checked here.", 409);
    const lookup = () =>
      db
        .from("member_deposit_accounts")
        .select("id,account_number,provider_account_id,customer_code,result_at")
        .eq("member_id", id)
        .eq("organization_id", org)
        .eq("key_fingerprint", keyFingerprint(key))
        .maybeSingle();
    const { data: a, error } = await lookup();
    const issued = Date.parse(a?.result_at || "");
    if (
      error ||
      !a?.customer_code ||
      !/^\d{10}$/.test(a.account_number) ||
      !/^\d+$/.test(a.provider_account_id) ||
      !Number.isFinite(issued)
    )
      return review();
    if (!(await allowAuthRequest("check-dva:" + org + ":" + id, 6)))
      return reply(
        "You’ve checked several times. Wait a few minutes and check your wallet history. Do not send another transfer.",
        429,
      );
    const now = Date.now(),
      since = Math.max(issued, now - 48 * 3600000);
    const dva = await provider(
      "dedicated_account/" + encodeURIComponent(a.provider_account_id),
      key,
    );
    if (
      dva?.active !== true ||
      dva.assigned !== true ||
      dva.currency !== "NGN" ||
      String(dva.id) !== a.provider_account_id ||
      dva.account_number !== a.account_number ||
      dva.customer?.customer_code !== a.customer_code ||
      !Number.isSafeInteger(dva.customer.id) ||
      dva.customer.id <= 0
    )
      return review();
    const params = new URLSearchParams({
      customer: String(dva.customer.id),
      status: "success",
      from: new Date(since).toISOString(),
      to: new Date(now).toISOString(),
      perPage: "50",
    });
    const rows = await provider("transaction?" + params, key);
    if (!Array.isArray(rows)) return review();
    const candidates = rows.filter(
      (t) =>
        t?.customer?.customer_code === a.customer_code &&
        t.customer.id === dva.customer.id &&
        t.status === "success" &&
        t.domain === "live" &&
        t.currency === "NGN" &&
        [t.channel, t.authorization?.channel].includes("dedicated_nuban"),
    );
    // Skip previously posted payments. The receipt RPC also serialises simultaneous webhook deliveries.
    const { data: posted, error: readError } = await db
      .from("paystack_bank_receipts")
      .select("provider_id,reference,amount,provider_fee")
      .eq("organization_id", org)
      .eq("member_id", id)
      .eq("mode", "live")
      .eq("status", "member")
      .is("receiving_account_id", null)
      .gte("created_at", new Date(since).toISOString());
    if (readError || !posted) return review();
    const pending = candidates.filter(
      (t) =>
        !posted.some(
          (r) => r.provider_id === String(t.id) && r.reference === t.reference,
        ),
    );
    let count = 0,
      net = 0,
      unresolved = rows.length >= 50 || pending.length > 5;
    for (const t of pending.slice(0, 5)) {
      if (
        typeof t.reference !== "string" ||
        !t.reference ||
        t.reference.length > 200 ||
        !Number.isSafeInteger(t.id) ||
        t.id <= 0
      ) {
        unresolved = true;
        continue;
      }
      try {
        const v = await provider(
          "transaction/verify/" + encodeURIComponent(t.reference),
          key,
        );
        const payment = checkedBankPayment(v, "live");
        const paid = Date.parse(v.paid_at || v.paidAt || "");
        if (
          v.id !== t.id ||
          v.amount !== t.amount ||
          payment.reference !== t.reference ||
          payment.customer !== a.customer_code ||
          v.customer.id !== dva.customer.id ||
          payment.receiver !== a.account_number ||
          !Number.isFinite(paid) ||
          paid < since ||
          paid > now ||
          (v.created_at && !(Date.parse(v.created_at) >= issued)) ||
          (v.authorization?.receiver_bank_account_number &&
            v.dedicated_account?.account_number &&
            v.dedicated_account.account_number !== payment.receiver)
        ) {
          unresolved = true;
          continue;
        }
        const current = await lookup();
        if (
          current.error ||
          !current.data ||
          current.data.id !== a.id ||
          current.data.account_number !== payment.receiver ||
          current.data.customer_code !== payment.customer ||
          current.data.provider_account_id !== a.provider_account_id
        )
          return review();
        const result = await db.rpc("record_paystack_receipt", {
          p_org: org,
          p_member: id,
          p_account: null,
          p_reference: payment.reference,
          p_provider: payment.providerId,
          p_amount: payment.amount,
          p_fee: payment.fee,
          p_mode: "live",
        });
        if (result.error || !result.data) {
          unresolved = true;
          continue;
        }
        const confirmed = await db
          .from("paystack_bank_receipts")
          .select("id")
          .eq("id", result.data)
          .eq("member_id", id)
          .eq("organization_id", org)
          .eq("status", "member")
          .eq("mode", "live")
          .eq("reference", payment.reference)
          .eq("provider_id", payment.providerId)
          .is("receiving_account_id", null)
          .maybeSingle();
        if (confirmed.error || !confirmed.data) {
          unresolved = true;
          continue;
        }
        count++;
        net += v.amount - v.fees;
      } catch {
        unresolved = true;
      }
    }
    if (count)
      return reply(
        count +
          " verified transfer" +
          (count === 1 ? " is" : "s are") +
          " in your wallet. Net credit after fees: " +
          naira(net) +
          "." +
          (unresolved
            ? " Some items still need review. Contact your cooperative if a deposit is missing."
            : ""),
      );
    if (unresolved) return review();
    // Paystack's requery queues a provider search. Acknowledgement never credits a wallet.
    let queued = false;
    if (
      /^[a-z0-9-]+$/.test(dva.bank?.slug || "") &&
      (await allowAuthRequest("requery-dva:" + org + ":" + a.id, 1))
    ) {
      const search = new URLSearchParams({
        account_number: a.account_number,
        provider_slug: dva.bank.slug,
        date: dateInLagos(now),
      });
      try {
        await provider("dedicated_account/requery?" + search, key);
        queued = true;
      } catch {
        /* A provider timeout is never proof of payment. */
      }
    }
    return reply(
      "No new confirmed bank transfer found. " +
        (queued ? "Paystack is checking today’s transfers. " : "") +
        "If debited, don’t pay again. Check your receipt’s beneficiary bank and last four digits, then check again in a few minutes. Contact your cooperative if the deposit is still missing.",
    );
  } catch {
    return reply(
      "The transfer check is unavailable. Refresh your wallet and try again later. Do not pay again.",
      503,
    );
  }
}
