import { staffSubscriptionActive } from "@/lib/staff-permissions";
type Org = Parameters<typeof staffSubscriptionActive>[0] & { scheduled_subscription_start?: string | null };
export function hasPremium(org: Org | null | undefined, now = Date.now()) {
  return !!org && ["premium_monthly","premium_annual"].includes(org.subscription_plan ?? "")
    && staffSubscriptionActive(org,now)
    && (!org.scheduled_subscription_start || Date.parse(org.scheduled_subscription_start)>now);
}
export type Branch = {id:string;name:string;active:boolean};
export type Listing = {id:string;member_id:string;full_name:string;branch:string};
export type Brand = {accent:string;logo:string|null};
export type Workspace = {
  branches:Branch[]; people:Listing[]; brand:Brand|null;
  key:{suffix:string;expires_at:string}|null;
};
