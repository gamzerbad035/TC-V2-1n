import { announcementsApi } from "@/lib/console/announcements-api";
export const GET = (r: Request) => announcementsApi(r, "members");
export const POST = (r: Request) => announcementsApi(r, "members");
export const PATCH = (r: Request) => announcementsApi(r, "members");
