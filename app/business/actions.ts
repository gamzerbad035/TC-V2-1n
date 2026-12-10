"use server";
import { revalidatePath } from "next/cache";
import { businessAccess } from "@/lib/business/server";

export async function configure(action: string, form: FormData) {
  const access = await businessAccess();
  if (!access) return { error: "Business access is required." };
  const { error } = await access.db.rpc("business_configure", {
    p_org: access.org,
    p_actor: access.actor.userId,
    p_action: action,
    p_data: Object.fromEntries(form),
  });
  if (error)
    return {
      error:
        error.code === "P0001"
          ? error.message
          : "Check the values, stock level and unique names or codes.",
    };
  revalidatePath("/business");
  return { error: "" };
}

export async function checkout(
  branch: string,
  id: string,
  items: { id: string; quantity: number; price: number }[],
  payments: { method: string; amount: string; reference: string }[],
) {
  const access = await businessAccess();
  if (!access) return { error: "Business access is required." };
  const { error } = await access.db.rpc("business_checkout", {
    p_org: access.org,
    p_actor: access.actor.userId,
    p_branch: branch,
    p_id: id,
    p_items: items,
    p_payments: payments,
  });
  if (error)
    return {
      error:
        error.code === "P0001"
          ? error.message
          : "Checkout could not be confirmed. Keep the cart and retry.",
    };
  revalidatePath("/business");
  return { error: "" };
}
