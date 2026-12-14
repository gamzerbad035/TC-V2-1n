import { ADMIN_INGRESS } from "@/lib/admin-gateway";
import { validGatewayRequest } from "@/lib/cloudflare-admin";
import { isIP } from "node:net";

function address(value: string) {
  if (value.includes("%")) return null;
  const family = isIP(value);
  if (family === 4) return value;
  // Compare compressed and expanded IPv6 consistently, without accepting
  // ports, zone IDs, CIDR ranges or forwarding chains.
  if (family === 6) return new URL(`http://[${value}]/`).hostname;
  return null;
}

// A staged deployment has no gateway variable. Once provisioned, invalid
// configuration and missing or ambiguous client addresses deny access.
export async function platformNetworkAllowed(
  headers: Pick<Headers, "get">,
  host: string,
  request?: Request,
) {
  if (host === ADMIN_INGRESS) {
    return (
      process.env.VERCEL_ENV === "production" &&
      (await validGatewayRequest(headers, request))
    );
  }
  if (
    process.env.ADMIN_ACCESS_MODE !== undefined &&
    process.env.ADMIN_ACCESS_MODE !== "staging"
  )
    return false;
  const configured = process.env.ADMIN_WIREGUARD_IPS;
  if (configured === undefined) return true;
  if (process.env.VERCEL !== "1") return false;
  const source = address(headers.get("x-vercel-forwarded-for")?.trim() || "");
  if (!source) return false;
  const gateways = configured.split(",").map((ip) => address(ip.trim()));
  return !gateways.includes(null) && gateways.includes(source);
}
