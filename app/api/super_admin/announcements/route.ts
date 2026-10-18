import { announcementsApi } from "@/lib/console/announcements-api";
export const GET = (r: Request) => announcementsApi(r, "platform");
export const POST = (r: Request) => announcementsApi(r, "platform");
export const PATCH = (r: Request) => announcementsApi(r, "platform");
