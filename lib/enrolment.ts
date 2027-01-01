import { createAdminClient } from "@/lib/supabase/server";
export type Policy = {
  approved: boolean;
  subscribed: boolean;
  ready: boolean;
  bvn: boolean;
  managed: boolean;
  paystack: boolean;
  checkout: boolean;
  simulated: boolean;
  numbers: boolean;
  request: "own" | "managed" | null;
};
export async function enrolment(org: string): Promise<Policy | null> {
  try {
    const { data, error } = await createAdminClient().rpc("enrolment_status", {
      p_org: org,
    });
    return error || !data ? null : data;
  } catch {
    return null;
  }
}
export const blocked =
  "Membership applications are paused. Your cooperative must be approved and connect a live payment gateway before members can join.";
export const reply = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
