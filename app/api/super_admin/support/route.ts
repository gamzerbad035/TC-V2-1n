import { supportLookup, supportReset } from "@/lib/account-support";
export const GET = (request: Request) => supportLookup(request, true);
export const POST = (request: Request) => supportReset(request, true);
