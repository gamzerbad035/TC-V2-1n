// Only a bounded integer may cross from Meta responses into history or the UI.
export function metaErrorCode(code: unknown): number | null {
  return typeof code === "number" &&
    Number.isInteger(code) &&
    code > 0 &&
    code < 100000000
    ? code
    : null;
}
export function rejection(code: number | null, http?: number) {
  let reason = "WhatsApp rejected the reply.";
  if (code === 190 || code === 102 || (!code && http === 401))
    reason =
      "Check the production WhatsApp access token. It may be invalid or expired.";
  else if (
    code === 10 ||
    code === 200 ||
    code === 131005 ||
    (!code && http === 403)
  )
    reason =
      "Check the system user’s messaging permission and access to this WhatsApp account.";
  else if (code === 100 || code === 131008 || code === 131009)
    reason =
      "Meta rejected a message field. Ask the customer to send a fresh text and check the recipient details.";
  else if (code === 131042) reason = "Check billing in WhatsApp Manager.";
  else if (code === 131047)
    reason = "The reply window has closed. Wait for another customer message.";
  else if (code === 131021)
    reason = "The sender and recipient cannot be the same WhatsApp number.";
  else if (code === 131026)
    reason =
      "WhatsApp could not deliver to this recipient. Ask them to message you again.";
  else if (code === 131030)
    reason = "Check the allowed recipient list for the Meta test number.";
  else if (code === 133010 || code === 131045)
    reason = "Check the sending number’s registration in WhatsApp Manager.";
  else if (code === 368 || code === 131031)
    reason = "Check account restrictions in WhatsApp Manager.";
  else if (
    [4, 80007, 130429, 131048, 131056].includes(code ?? 0) ||
    http === 429
  )
    reason = "WhatsApp is limiting messages. Wait before trying again.";
  return reason + (code ? ` (Meta ${code})` : http ? ` (HTTP ${http})` : "");
}
