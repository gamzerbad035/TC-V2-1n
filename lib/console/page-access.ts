import { redirect } from "next/navigation";
import { platformActor } from "./server";
import { PLATFORM_LOGIN } from "@/lib/platform-access";

export async function requirePlatformActor() {
  const actor = await platformActor();
  if (!actor) redirect(PLATFORM_LOGIN);
  return actor;
}
