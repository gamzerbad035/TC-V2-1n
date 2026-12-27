export const gateways = {
  flutterwave: {
    name: "Flutterwave",
    fields: [["secret", "Secret key (v3)"]],
    site: "https://developer.flutterwave.com/docs/collections-inflow/flutterwave-standard",
  },
  monnify: {
    name: "Monnify",
    fields: [
      ["key", "API key"],
      ["secret", "Secret key"],
      ["contract", "Contract code"],
    ],
    site: "https://developers.monnify.com/docs/collections/quickstart",
  },
  interswitch: {
    name: "Interswitch",
    fields: [
      ["merchant", "Merchant code"],
      ["item", "NGN pay item ID"],
    ],
    site: "https://docs.interswitchgroup.com/docs/web-checkout",
  },
} as const;
export type Gateway = keyof typeof gateways;
export type Connection = {
  id: string;
  gateway: Gateway;
  environment: "live" | "sandbox";
  enabled: boolean;
};
export type Direction = { url: string; fields?: Record<string, string> };
export const webpay = (test: boolean) =>
  "https://newwebpay" +
  (test ? "-sandbox" : "") +
  ".interswitchng.com/collections/w/pay";
export function approvedDestination(
  gateway: Gateway,
  test: boolean,
  value: string,
) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return false;
  if (gateway === "interswitch") return url.href === webpay(test);
  if (gateway === "flutterwave")
    return url.hostname === "checkout.flutterwave.com";
  return (
    test
      ? [
          "sandbox.sdk.monnify.com",
          "sandbox.monnify.com",
          "sandbox.checkout.monnify.com",
        ]
      : ["sdk.monnify.com", "checkout.monnify.com"]
  ).includes(url.hostname);
}
