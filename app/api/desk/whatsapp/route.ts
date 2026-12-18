import { readWhatsApp, writeWhatsApp } from "@/lib/whatsapp/inbox";
export const GET = (req: Request) => readWhatsApp(req, true);
export const POST = (req: Request) => writeWhatsApp(req, true);
