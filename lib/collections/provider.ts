import {
  approvedDestination,
  gateways,
  webpay,
  type Connection,
  type Direction,
  type Gateway,
} from "./options";

type Keys = Record<string, string>;
type Charge = {
  reference: string;
  amount: number;
  external_reference?: string | null;
};
export const validGateway = (name: unknown): name is Gateway =>
  typeof name === "string" && Object.hasOwn(gateways, name);
export function parseKeys(gateway: Gateway, test: boolean, input: unknown) {
  const out: Keys = {};
  for (const [key] of gateways[gateway].fields) {
    const value = (input as Keys | null)?.[key]?.trim();
    if (!value || !/^\S{2,512}$/.test(value)) throw Error("Invalid key");
    out[key] = value;
  }
  if (
    gateway === "flutterwave" &&
    !(test ? /^FLWSECK_TEST-/ : /^FLWSECK-/).test(out.secret)
  )
    throw Error("Wrong key mode");
  if (
    gateway === "interswitch" &&
    (!/^[\w-]+$/.test(out.merchant) || !/^[\w-]+$/.test(out.item))
  )
    throw Error("Invalid merchant");
  return out;
}
async function api(url: string, auth?: string, body?: object) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(auth ? { Authorization: auth } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("Provider unavailable");
  return response.json();
}
async function monnify(keys: Keys, test: boolean, path: string, body?: object) {
  const base = test ? "https://sandbox.monnify.com" : "https://api.monnify.com";
  const auth = await api(
    base + "/api/v1/auth/login",
    "Basic " + Buffer.from(keys.key + ":" + keys.secret).toString("base64"),
    {},
  );
  if (auth.requestSuccessful !== true || !auth.responseBody?.accessToken)
    throw Error("Authentication failed");
  const result = await api(
    base + path,
    "Bearer " + auth.responseBody.accessToken,
    body,
  );
  if (result.requestSuccessful !== true || !result.responseBody)
    throw Error("Payment unavailable");
  return result.responseBody;
}
export function minor(value: unknown) {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    !/^\d+(\.\d{1,2}0*)?$/.test(String(value))
  )
    throw Error("Invalid amount");
  const result = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(result)) throw Error("Invalid amount");
  return result;
}
export async function start(
  c: Connection,
  keys: Keys,
  intent: Charge,
  email: string,
  name: string,
  callback: string,
): Promise<{ destination: Direction; external?: string }> {
  const test = c.environment === "sandbox",
    { amount, reference } = intent;
  if (c.gateway === "interswitch")
    return {
      destination: {
        url: webpay(test),
        fields: {
          merchant_code: keys.merchant,
          pay_item_id: keys.item,
          txn_ref: reference,
          currency: "566",
          amount: String(minor(amount)),
          site_redirect_url: callback,
          cust_email: email,
          cust_id: reference,
        },
      },
    };
  let url: string, external: string | undefined;
  if (c.gateway === "flutterwave") {
    const result = await api(
      "https://api.flutterwave.com/v3/payments",
      "Bearer " + keys.secret,
      {
        tx_ref: reference,
        amount: amount.toFixed(2),
        currency: "NGN",
        redirect_url: callback,
        customer: { email, name },
        customizations: { title: "CoovantaOS wallet deposit" },
      },
    );
    if (result.status !== "success") throw Error("Payment unavailable");
    url = result.data.link;
  } else {
    const result = await monnify(
      keys,
      test,
      "/api/v1/merchant/transactions/init-transaction",
      {
        amount,
        customerName: name,
        customerEmail: email,
        paymentReference: reference,
        paymentDescription: "CoovantaOS wallet deposit",
        currencyCode: "NGN",
        contractCode: keys.contract,
        redirectUrl: callback,
      },
    );
    url = result.checkoutUrl;
    external = result.transactionReference;
    if (
      !external ||
      typeof external !== "string" ||
      result.paymentReference !== reference
    )
      throw Error("Reference mismatch");
  }
  if (!approvedDestination(c.gateway, test, url))
    throw Error("Unexpected payment destination");
  return { destination: { url }, external };
}
export async function verify(c: Connection, keys: Keys, intent: Charge) {
  const test = c.environment === "sandbox",
    ref = intent.reference,
    expected = minor(intent.amount);
  let id: unknown, net: number;
  if (c.gateway === "flutterwave") {
    const r = await api(
      "https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" +
        encodeURIComponent(ref),
      "Bearer " + keys.secret,
    );
    const d = r.data;
    if (
      r.status !== "success" ||
      d?.status !== "successful" ||
      d.tx_ref !== ref ||
      d.currency !== "NGN" ||
      minor(d.amount) !== expected ||
      minor(d.charged_amount) < expected
    )
      throw Error("Unverified payment");
    id = d.id;
    net = minor(d.amount_settled);
  } else if (c.gateway === "monnify") {
    if (!intent.external_reference) throw Error("Unknown transaction");
    const d = await monnify(
      keys,
      test,
      "/api/v2/transactions/" + encodeURIComponent(intent.external_reference),
    );
    if (
      d.paymentStatus !== "PAID" ||
      d.transactionReference !== intent.external_reference ||
      d.paymentReference !== ref ||
      (d.currencyCode ?? d.currency) !== "NGN" ||
      minor(d.amountPaid) !== expected
    )
      throw Error("Unverified payment");
    id = d.transactionReference;
    net = minor(d.settlementAmount);
  } else {
    const params = new URLSearchParams({
      merchantcode: keys.merchant,
      transactionreference: ref,
      amount: String(expected),
    });
    const d = await api(
      "https://" +
        (test ? "sandbox" : "webpay") +
        ".interswitchng.com/collections/api/v1/gettransaction.json?" +
        params,
    );
    const currency = d.CurrencyCode ?? d.Currency;
    if (
      d.ResponseCode !== "00" ||
      d.MerchantReference !== ref ||
      String(d.Amount) !== String(expected) ||
      (currency != null && !["566", "NGN"].includes(String(currency)))
    )
      throw Error("Unverified payment");
    // WebPAY requery returns gross kobo for the merchant's NGN pay item, not a fee breakdown.
    id = d.PaymentReference;
    net = expected;
  }
  if (
    (typeof id !== "string" && typeof id !== "number") ||
    !id ||
    !String(id).trim() ||
    net <= 0 ||
    net > expected
  )
    throw Error("Settlement unavailable");
  return { providerId: String(id), fee: (expected - net) / 100 };
}
