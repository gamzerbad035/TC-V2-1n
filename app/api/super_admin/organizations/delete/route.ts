import { cacType } from "@/lib/cac-registration";
import { removeDocuments } from "@/lib/cac-storage";
import { removeOrphanedAuthUser } from "@/lib/remove-orphaned-auth-user";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { platformBillingKey } from "@/lib/subscription-billing";
import { provider } from "@/lib/cooperative-wallet";
import { NextResponse } from "next/server";
import { z } from "zod";

const input = z.object({
  organizationId: z.string().uuid(),
  confirmationText: z.literal("DELETE PERMANENTLY"),
  deleteReason: z.string().trim().min(1).max(500),
});
const blocked = "This cooperative has payment or financial history. Suspend it to keep its records available for review.";
const waiting = "An open or unconfirmed checkout is linked to this cooperative. Wait for it to expire and retry once Paystack confirms it was unpaid.";
const unavailable = "Unable to check the payment status. No records were removed. Retry later.";
const fail = (error: string, status = 409) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  try {
    const actor = await platformActor();
    if (!actor) return fail("An active platform administrator with MFA is required.", 403);
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return fail("Provide a reason of up to 500 characters and type DELETE PERMANENTLY.", 400);
    const { organizationId, deleteReason } = parsed.data;
    const db = createAdminClient();
    const invoices = await db.from("cooperative_subscription_invoices")
      .select("status,reference,expires_at,authorization_url,paid_at,provider_id,result")
      .eq("organization_id", organizationId).eq("mode", "live");
    if (invoices.error || !invoices.data) return fail(unavailable, 503);
    const confirmed: string[] = [];
    for (const i of invoices.data) {
      if (i.paid_at != null || i.provider_id != null || i.result != null ||
          !["draft", "pending"].includes(i.status)) return fail(blocked);
      if (!(Date.parse(i.expires_at) <= Date.now())) return fail(waiting);
      if (i.status === "draft" && i.authorization_url == null) continue;
      try {
        const key = platformBillingKey();
        if (!key.startsWith("sk_live_")) return fail(unavailable, 503);
        const d = await provider("transaction/verify/" + encodeURIComponent(i.reference), key);
        if (d.reference !== i.reference || d.domain !== "live" || !d.id)
          return fail(unavailable, 503);
        if (d.status === "success" || d.paid_at || d.paidAt) return fail(blocked);
        if (!["abandoned", "failed"].includes(d.status)) return fail(waiting);
        confirmed.push(i.reference);
      } catch {
        return fail(unavailable, 503);
      }
    }

    const { data, error } = await db.rpc("remove_unpaid_cooperative", {
      p_org: organizationId, p_actor: actor.userId, p_reason: deleteReason, p_confirmed: confirmed,
    });
    if (error || !data?.removed) {
      await recordAdminEvent(request, actor, "cooperative.deletion_blocked", "failure",
        { organizationId, code: error?.code });
      if (error?.message === "cooperative_missing") return fail("Cooperative no longer exists. Refresh the list.", 404);
      if (error?.message === "checkout_protected") return fail(waiting);
      if (error?.message === "financial_history_protected") return fail(blocked);
      if (error?.code === "23503")
        return fail("Protected records are still linked. No changes were made. Suspend the cooperative or contact support.");
      return fail("Deletion could not be confirmed. Refresh the list before trying again.", 503);
    }

    // Storage and Auth are external to the transaction. Only clean up after commit.
    let documentsRemoved = false;
    let authCleanupIncomplete = false;
    try {
      const type = cacType(data.registrationType);
      documentsRemoved = !type || await removeDocuments(
        db, type.documents.map(({ kind }) => organizationId + "/" + kind),
      );
    } catch { documentsRemoved = false; }
    for (const id of data.users || []) {
      try { await removeOrphanedAuthUser(id); }
      catch { authCleanupIncomplete = true; }
    }
    await recordAdminEvent(request, actor, "cooperative.deleted", "success",
      { organizationId, documentsRemoved, authCleanupIncomplete });
    return NextResponse.json({
      success: true, authCleanupIncomplete,
      message: "Cooperative deleted.",
      warning: !documentsRemoved || authCleanupIncomplete
        ? "Cooperative deleted. Contact support to complete document or sign-in account cleanup."
        : undefined,
    });
  } catch {
    return fail("Unable to confirm deletion. Refresh the list before retrying.", 503);
  }
}
