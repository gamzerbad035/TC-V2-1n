"use server";
import { revalidatePath } from "next/cache";
import { businessAccess,cashierAccess } from "@/lib/business/server";

export async function configure(action: string, form: FormData, id: string) {
  const access = await businessAccess();
  if (!access) return { error: "Business access is required." };
  if(action==="cashier"){
    const email=String(form.get("email")??"").trim().toLowerCase();
    const result=await access.db.rpc("manage_business_cashier",{p_org:access.org,p_owner:access.actor.userId,p_email:email,p_branch:form.get("branch")||null});
    if(result.error)return {error:"Cashier access could not be saved."};
    revalidatePath("/business");return {error:""};
  }
  const { error } = await access.db.rpc(
    ["edit", "archive", "transfer"].includes(action)
      ? "business_catalogue"
      : "business_command",
    {
      p_org: access.org,
      p_actor: access.actor.userId,
      p_id: id,
      p_action: action,
      p_data: Object.fromEntries(form),
    },
  );
  if (error)
    return {
      error:
        error.code === "P0001"
          ? error.message
          : "Check the values, stock level and unique names or codes.",
    };
  revalidatePath("/business", "layout");
  return { error: "" };
}

export async function checkout(
  branch: string,
  id: string,
  items: { id: string; quantity: number; price: number }[],
  payments: { method: string; amount: string; reference: string }[],
) {
  const access = await businessAccess() ?? await cashierAccess();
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
  revalidatePath("/business", "layout");
  return { error: "" };
}
