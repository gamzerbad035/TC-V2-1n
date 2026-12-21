// The authenticator reads the issuer from the QR code. Supabase's friendly
// name identifies the factor separately in account settings.
export function totpEnrollment(friendlyName: string) {
  return {
    factorType: "totp",
    issuer: "CoovantaOS",
    friendlyName,
  } as const;
}
