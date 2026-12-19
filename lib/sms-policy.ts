// Shared by the composer and server. Normalize before deduplication.
export function smsPhone(phone?: string | null) {
  if (typeof phone !== "string" || !/^\+?[\d ()-]+$/.test(phone.trim()))
    return "";
  const local = phone.replace(/\D/g, "").replace(/^(?:234|0)/, "");
  return /^[789][01]\d{8}$/.test(local) ? "234" + local : "";
}

export function smsParts(message: string) {
  // Termii treats special characters (including GSM extension characters) as Unicode.
  const unicode =
    /[^a-zA-Z0-9 @£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#%&()*+,\-.:<=>?¡ÄÖÑÜ§¿äöñüà]/u.test(
      message,
    );
  const limit = unicode ? 70 : 160,
    part = unicode ? 67 : 153;
  let count = message.length ? 1 : 0;
  if (message.length > limit) {
    let used = 0;
    for (const ch of message) {
      if (used + ch.length > part) {
        count++;
        used = 0;
      }
      used += ch.length;
    }
  }
  return { units: count, unicode };
}
export function memberNotice(name: string, body: string) {
  return name.replace(/\s+/g, " ").trim().slice(0, 60) + ": " + body.trim();
}
export type SmsTotals = {
  delivered: number;
  failed: number;
  pending: number;
  used: number;
};
