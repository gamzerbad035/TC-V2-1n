import { supportLookup, supportReset } from "@/lib/account-support";
export const GET = (request: Request) => supportLookup(request, false);
export const POST = (request: Request) => supportReset(request, false);
