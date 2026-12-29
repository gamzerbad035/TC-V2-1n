import { validPassword, normalizeEmail } from "@/lib/auth-input";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { sendAdminInvitation } from "@/lib/admin-invitation";
import { type NextRequest, NextResponse } from "next/server";
import { removeOrphanedAuthUser } from "@/lib/remove-orphaned-auth-user";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  try {
    if (!(await platformActor())) return NextResponse.json({error:"Platform administrator with MFA required."},{status:403});
    const supabase = createAdminClient();
    // Get all super admins
    const { data: superAdmins, error } = await supabase
      .from("super_admins")
      .select("id,user_id,full_name,email,phone,status,created_at")
      .eq("role","super_admin")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: "Administrative accounts are unavailable. Please retry." }, { status: 500 });
    }

    return NextResponse.json({ superAdmins },{headers:{"Cache-Control":"private, no-store"}});
  } catch (error: any) {
    return NextResponse.json({ error: "Administrative accounts are unavailable. Please retry." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor=await platformActor();
    if(!actor) return NextResponse.json({error:"Platform administrator with MFA required."},{status:403});
    const user=actor.user;
    const adminClient=createAdminClient();
    const supabase=adminClient;

    const { full_name, email, phone, password } =
      await request.json();

    if (!full_name || !email || !password) {
      return NextResponse.json(
        { error: "Full name, email, and password are required" },
        { status: 400 },
      );
    }

    if (
      typeof email !== "string" || typeof password !== "string" || !normalizeEmail(email) ||
      !validPassword(password) ||
      typeof full_name !== "string" ||
      !full_name.trim() || full_name.trim().length > 120
    )
      return NextResponse.json(
        {
          error:
            "Use a valid email, name and a password of at least eight characters with uppercase, lowercase, number and symbol.",
        },
        { status: 400 },
      );
    // Check if email already exists
    const { data: existingAdmin, error: checkError } = await supabase
      .from("super_admins")
      .select("id")
      .eq("email", email.toLowerCase())
      .maybeSingle();

    if(checkError)throw checkError;
    if (existingAdmin) {
      return NextResponse.json(
        { error: "An administrative account already uses this email address." },
        { status: 400 },
      );
    }

    // Create auth user
    const { data: authData, error: authError } =
      await adminClient.auth.admin.createUser({
        email: email.toLowerCase(),
        password,
        email_confirm: true,
        user_metadata: {
          full_name,
          role: "super_admin",
        },
      });

    if (authError || !authData.user) {
      return NextResponse.json(
        { error: authError?.message || "Failed to create user account" },
        { status: 400 },
      );
    }

    // Create super admin record
    const { data: newSuperAdmin, error: superAdminError } = await adminClient
      .from("super_admins")
      .insert({
        user_id: authData.user.id,
        full_name,
        email: email.toLowerCase(),
        phone: phone || null,
        role: "super_admin",
        status: "active",
        permissions: {
          manage_cooperatives: true,
          manage_subscriptions: true,
          view_reports: true,
          manage_settings: true,
          create_super_admins: false,
        },
        created_by: user.id,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (superAdminError) {
      // Cleanup auth user if super admin creation fails
      await adminClient.auth.admin.deleteUser(authData.user.id);
      return NextResponse.json(
        { error: superAdminError.message },
        { status: 400 },
      );
    }

    let invitationEmailSent = false;
    try {
      await sendAdminInvitation(email);
      invitationEmailSent = true;
    } catch {
      console.error("Administrator invitation could not be delivered");
    }

    await recordAdminEvent(
      request,
      {
        userId: user.id,
        email: user.email || "",
        kind: "platform",
        organizationId: null,
      },
      "administrator.created",
      "success",
      { administratorId: newSuperAdmin.id, invitationEmailSent },
    );
    return NextResponse.json({
      success: true,
      invitationEmailSent,
      superAdmin: newSuperAdmin,
      message: "Administrative account created.",
    });
  } catch (error: any) {
    console.error("[v0] Error creating administrative account:", error);
    return NextResponse.json({ error: "Administrative accounts are unavailable. Please retry." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const actor=await platformActor();
    if(!actor) return NextResponse.json({error:"Platform administrator with MFA required."},{status:403});
    const user=actor.user;
    const adminClient=createAdminClient();
    const supabase=adminClient;

    const { searchParams } = new URL(request.url);
    const adminId = searchParams.get("id");

    if (!adminId) {
      return NextResponse.json(
        { error: "Admin ID is required" },
        { status: 400 },
      );
    }

    // Get the super admin to delete
    const { data: adminToDelete } = await supabase
      .from("super_admins")
      .select("id,user_id")
      .eq("role","super_admin")
      .eq("id", adminId)
      .single();

    if (!adminToDelete) {
      return NextResponse.json(
        { error: "Administrative account not found." },
        { status: 404 },
      );
    }

    // Prevent deleting yourself
    if (adminToDelete.user_id === user.id) {
      return NextResponse.json(
        { error: "You cannot delete your own account" },
        { status: 400 },
      );
    }

    // Delete the super admin record
    const { error: deleteError } = await adminClient
      .from("super_admins")
      .delete()
      .eq("id", adminId);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    let cleanupPending = false;
    if (adminToDelete.user_id) {
      try { await removeOrphanedAuthUser(adminToDelete.user_id); }
      catch { cleanupPending = true; }
    }

    await recordAdminEvent(
      request,
      {
        userId: user.id,
        email: user.email || "",
        kind: "platform",
        organizationId: null,
      },
      "administrator.removed",
      "success",
      { administratorId: adminId, cleanupPending },
    );
    return NextResponse.json({
      success: true,
      message: cleanupPending ? "Administrative access removed. Support must complete sign-in cleanup." : "Administrative access removed.",
    });
  } catch (error: any) {
    console.error("[v0] Error deleting administrative account:", error);
    return NextResponse.json({ error: "Administrative accounts are unavailable. Please retry." }, { status: 500 });
  }
}
