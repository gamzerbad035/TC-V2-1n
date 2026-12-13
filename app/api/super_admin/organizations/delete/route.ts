import { cacType } from "@/lib/cac-registration";
import { removeDocuments } from "@/lib/cac-storage";
import { removeOrphanedAuthUser } from "@/lib/remove-orphaned-auth-user";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const consoleActor = await platformActor();
    if (!consoleActor)
      return NextResponse.json(
        { error: "Active platform administrator with MFA required" },
        { status: 403 },
      );
    const supabase = await createClient();
    const adminClient = createAdminClient();

    // Check if user is super admin
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: superAdmin } = await supabase
      .from("super_admins")
      .select("*")
      .eq("user_id", user.id)
      .single();

    if (!superAdmin) {
      return NextResponse.json(
        { error: "Administrative access is required." },
        { status: 403 },
      );
    }

    const body = await request.json();
    const { organizationId, confirmationText, deleteReason } = body;

    if (!organizationId) {
      return NextResponse.json(
        { error: "Organization ID is required" },
        { status: 400 },
      );
    }

    // Verify confirmation text
    if (confirmationText !== "DELETE PERMANENTLY") {
      return NextResponse.json(
        { error: "Invalid confirmation text" },
        { status: 400 },
      );
    }

    console.log("[v0] Administrative account deleting organization:", organizationId);

    // Get organization details first
    const { data: organization, error: orgError } = await adminClient
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single();

    if (orgError || !organization) {
      console.error("[v0] Organization not found:", orgError);
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 },
      );
    }

    const paid = await adminClient
      .from("cooperative_subscription_invoices")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("mode", "live")
      .not("paid_at", "is", null);
    if (paid.error)
      return NextResponse.json(
        {
          error:
            "Payment records could not be checked. Deletion is unavailable.",
        },
        { status: 503 },
      );
    if ((paid.count || 0) > 0)
      return NextResponse.json(
        {
          error:
            "This cooperative has verified payment records. Reject or suspend it and retain its history for review; permanent deletion is unavailable.",
        },
        { status: 409 },
      );
    const linkedAccounts = await Promise.all(
      ["members", "cooperative_users", "organization_admins"].map((table) =>
        adminClient
          .from(table)
          .select("user_id")
          .eq("organization_id", organizationId),
      ),
    );
    if (linkedAccounts.some((result) => result.error))
      return NextResponse.json(
        {
          error:
            "Linked accounts could not be verified. Deletion is unavailable.",
        },
        { status: 503 },
      );
    const nativeUserIds = [
      ...new Set(
        linkedAccounts.flatMap((result) =>
          (result.data || [])
            .map((row) => row.user_id)
            .filter((id): id is string => typeof id === "string"),
        ),
      ),
    ];

    // Count related records to inform the user
    const { count: memberCount } = await adminClient
      .from("members")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", organizationId);

    const { count: staffCount } = await adminClient
      .from("cooperative_users")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", organizationId);

    const { count: adminCount } = await adminClient
      .from("organization_admins")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", organizationId);

    console.log("[v0] Deleting cooperative with:", {
      members: memberCount,
      staff: staffCount,
      admins: adminCount,
    });

    // Delete in proper order (child records first)

    // 1. Delete savings-related records
    await adminClient
      .from("savings_contributions")
      .delete()
      .eq("organization_id", organizationId);
    await adminClient
      .from("member_program_enrollments")
      .delete()
      .eq("organization_id", organizationId);
    await adminClient
      .from("savings_programs")
      .delete()
      .eq("organization_id", organizationId);

    // 2. Delete loan-related records
    await adminClient
      .from("loan_payments")
      .delete()
      .eq("organization_id", organizationId);
    await adminClient
      .from("loans")
      .delete()
      .eq("organization_id", organizationId);
    await adminClient
      .from("loan_products")
      .delete()
      .eq("organization_id", organizationId);

    // 3. Delete shares-related records
    await adminClient
      .from("share_purchases")
      .delete()
      .eq("organization_id", organizationId);
    await adminClient
      .from("shares")
      .delete()
      .eq("organization_id", organizationId);

    // 4. Delete wallet and transaction records
    await adminClient
      .from("transactions")
      .delete()
      .eq("organization_id", organizationId);

    // Delete member wallets (need to get member IDs first)
    const { data: members } = await adminClient
      .from("members")
      .select("id")
      .eq("organization_id", organizationId);

    if (members && members.length > 0) {
      const memberIds = members.map((m) => m.id);
      await adminClient
        .from("member_wallets")
        .delete()
        .in("member_id", memberIds);
    }

    // 5. Delete settings and configuration
    await adminClient
      .from("paystack_settings")
      .delete()
      .eq("organization_id", organizationId);
    await adminClient
      .from("organization_settings")
      .delete()
      .eq("organization_id", organizationId);

    // 6. Delete notifications and broadcasts
    await adminClient
      .from("notifications")
      .delete()
      .eq("organization_id", organizationId);
    await adminClient
      .from("broadcasts")
      .delete()
      .eq("organization_id", organizationId);

    // 7. Delete subscription history
    await adminClient
      .from("subscription_change_history")
      .delete()
      .eq("organization_id", organizationId);

    // 8. Delete users (members, staff, admins)
    await adminClient
      .from("members")
      .delete()
      .eq("organization_id", organizationId);
    await adminClient
      .from("cooperative_users")
      .delete()
      .eq("organization_id", organizationId);
    await adminClient
      .from("organization_admins")
      .delete()
      .eq("organization_id", organizationId);

    // 9. Finally, delete the organization itself
    const { error: deleteError } = await adminClient
      .from("organizations")
      .delete()
      .eq("id", organizationId);

    if (deleteError) {
      console.error("[v0] Error deleting organization:", deleteError);
      return NextResponse.json(
        {
          error: "Failed to delete organization",
          details: deleteError.message,
        },
        { status: 500 },
      );
    }

    const type = cacType(organization.registration_type);
    const documentsRemoved =
      !type ||
      (await removeDocuments(
        adminClient,
        type.documents.map(({ kind }) => `${organization.id}/${kind}`),
      ));
    let authCleanupIncomplete = false;
    for (const id of nativeUserIds) {
      try {
        await removeOrphanedAuthUser(id);
      } catch {
        authCleanupIncomplete = true;
      }
    }

    // Log the deletion
    console.log("[v0] Organization deleted successfully:", {
      organizationId,
      organizationName: organization.name,
      cooperativeId: organization.cooperative_id,
      deletedBy: user.email,
      reason: deleteReason,
      membersDeleted: memberCount,
      staffDeleted: staffCount,
      adminsDeleted: adminCount,
    });

    await recordAdminEvent(
      request,
      consoleActor,
      "cooperative.deleted",
      "success",
      { organizationId, documentsRemoved },
    );

    return NextResponse.json({
      success: true,
      authCleanupIncomplete,
      warning: !documentsRemoved
        ? "Cooperative deleted. Contact support to finish private document cleanup."
        : authCleanupIncomplete
          ? "Cooperative deleted, but some authentication accounts need cleanup by support before their emails can be reused."
          : undefined,
      message: `Cooperative "${organization.name}" has been deleted.`,
      deletedRecords: {
        members: memberCount,
        staff: staffCount,
        admins: adminCount,
      },
    });
  } catch (error) {
    console.error("[v0] Error in delete cooperative API:", error);
    return NextResponse.json(
      {
        error: "Failed to delete cooperative",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
