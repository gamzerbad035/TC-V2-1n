import { reviewRegistration } from "@/lib/registration-review";
export const POST = (request: Request) => reviewRegistration(request, false);
