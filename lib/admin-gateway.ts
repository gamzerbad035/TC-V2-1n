// Public routing identifiers. Neither a hostname nor an Access token alone
// authorizes an origin request.
export const ADMIN_WORKER = "coovantaos-access.coovantaos.workers.dev";
export const ADMIN_INGRESS =
  "console-0d8b6534b6fbcac2f94d54ddfe9c968e.coovantaos.com.ng";
export const isGatewayHost = (host: string) =>
  host === ADMIN_WORKER || host === ADMIN_INGRESS;
