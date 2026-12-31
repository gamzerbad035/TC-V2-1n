import {
  profileFields,
  profileSections,
  filled,
  additions,
} from "@/lib/member-profile-fields";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { publicMember } from "@/lib/public-member";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export async function GET() {
  try {
    const session = await getMemberSession();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();

    const { data: member, error } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();

    if (error || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    const { data: organization } = await supabase
      .from("organizations")
      .select(
        "id,name,cooperative_id,status,subscription_plan,subscription_status,subscription_end_date",
      )
      .eq("id", session.organizationId)
      .single();

    if (!organization)
      return NextResponse.json(
        { error: "Your cooperative information could not be loaded." },
        { status: 503 },
      );
    return NextResponse.json({
      member: member ? publicMember(member) : null,
      organization: {
        id: organization.id,
        name: organization.name,
        cooperative_id: organization.cooperative_id,
        memberSms: staffSubscriptionActive(organization),
      },
    });
  } catch (error) {
    console.error("Profile GET error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getMemberSession();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (
      session.requirePasswordChange ||
      !request.headers.get("origin") ||
      !hasSameRequestOrigin(request)
    )
      return NextResponse.json(
        { error: "Sign in again and complete your password setup." },
        { status: 403 },
      );
    const body = await request.json();
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      profileFields.some(
        (k) =>
          body[k] != null &&
          !(k === "monthly_income" && typeof body[k] === "number") &&
          (typeof body[k] !== "string" || body[k].length > 2000),
      )
    )
      return NextResponse.json(
        { error: "Enter valid profile details." },
        { status: 400 },
      );
    const supabase = createAdminClient();

    // Get current member data first
    const { data: currentMember, error: fetchError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();

    if (fetchError || !currentMember) {
      console.error("Failed to fetch current member:", fetchError);
      return NextResponse.json(
        {
          error: "Member not found",
          details: "Please sign in again.",
        },
        { status: 404 },
      );
    }

    const current = currentMember as Record<string, unknown>;
    if (
      Object.keys(body).some(
        (k) => k !== "confirmPassword" && !profileFields.includes(k),
      ) ||
      profileFields.some(
        (k) =>
          Object.hasOwn(body, k) &&
          filled(current[k]) &&
          String(body[k] ?? "").trim() !== String(current[k]).trim(),
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Saved member details are locked. Refresh your profile before continuing.",
        },
        { status: 409 },
      );
    }
    const data = additions(current, body, profileFields);
    if (!Object.keys(data).length)
      return NextResponse.json(
        { error: "Fill an empty field first." },
        { status: 400 },
      );
    const bankChanged = profileSections.bank.some((k) => k in data);
    const bank = { ...current, ...data };
    // Validation errors array
    const validationErrors: string[] = [];

    // Validate phone number format
    if (data.phone && data.phone.trim()) {
      const phoneRegex = /^[0-9+\-\s()]{10,15}$/;
      if (!phoneRegex.test(data.phone.trim()) || data.phone.replace(/\D/g,"").length < 10) {
        validationErrors.push("Phone number must be 10-15 digits");
      }
    }

    // Validate date of birth
    if (data.date_of_birth) {
      const dob = new Date(data.date_of_birth);
      const today = new Date();
      const age = today.getUTCFullYear() - dob.getUTCFullYear() -
        Number(today.toISOString().slice(5,10) < data.date_of_birth.slice(5));

      if (isNaN(dob.getTime()) || dob.toISOString().slice(0,10)!==data.date_of_birth) {
        validationErrors.push("Invalid date of birth");
      } else if (age < 18) {
        validationErrors.push("Member must be at least 18 years old");
      } else if (age > 120) {
        validationErrors.push("Invalid date of birth");
      }
    }

    // Validate bank account number
    if (data.bank_account_number && data.bank_account_number.trim()) {
      const accountNum = data.bank_account_number.trim();
      if (!/^\d{10}$/.test(accountNum)) {
        validationErrors.push("Bank account number must be exactly 10 digits");
      }
    }

    // Validate bank details completeness
    if (
      bankChanged &&
      !["bank_account_number", "bank_account_name", "bank_code"].every((k) =>
        filled(bank[k]),
      )
    ) {
      validationErrors.push(
        "All bank details (account number, account name, and bank) must be provided together",
      );
    }

    // Validate monthly income
    if (
      data.monthly_income !== undefined &&
      data.monthly_income !== null &&
      data.monthly_income !== ""
    ) {
      const income = Number(data.monthly_income);
      if (!Number.isFinite(income) || income < 0) {
        validationErrors.push("Monthly income must be a positive number");
      }
    }

    // Return validation errors if any
    if (validationErrors.length > 0) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validationErrors.join(", "),
          validationErrors,
        },
        { status: 400 },
      );
    }

    const updateData: Record<string, unknown> = {
      ...data,
      updated_at: new Date().toISOString(),
    };
    if ("monthly_income" in data)
      updateData.monthly_income = Number(data.monthly_income);
    if ("phone" in data)
      Object.assign(updateData, {
        phone_verified: false,
        phone_verified_at: null,
      });
    if (data.first_name || data.last_name) {
      const name = [
        data.first_name || current.first_name,
        data.last_name || current.last_name,
      ]
        .filter(Boolean)
        .join(" ")
        .trim();
      if (!filled(current.full_name)) updateData.full_name = name;
      else if (
        name.toLowerCase().replace(/\s+/g, " ") !==
        String(current.full_name).trim().toLowerCase().replace(/\s+/g, " ")
      )
        return NextResponse.json(
          { error: "Use the name on your membership record." },
          { status: 409 },
        );
    }
    if (bankChanged) {
      const denied = await confirmMemberActionPassword(
        session,
        body.confirmPassword,
      );
      if (denied) return denied;
    }
    // Compare the original values in the write itself. A second tab cannot overwrite a first save.
    let write = supabase
      .from("members")
      .update(updateData)
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId);
    for (const field of Object.keys(data)) {
      write =
        current[field] == null
          ? write.is(field, null)
          : write.eq(field, current[field]);
    }
    const { data: updatedMember, error } = await write.select().maybeSingle();
    if (!error && !updatedMember)
      return NextResponse.json(
        {
          error:
            "Profile details changed. Refresh and review the saved information.",
        },
        { status: 409 },
      );

    if (error) {
      console.error("Database update error:", error);

      // Provide specific error messages
      let errorMessage = "Failed to update profile";
      let details = "Your changes could not be saved. Please retry.";

      if (error.code === "23502") {
        errorMessage = "Required field missing";
        details = "A required field was not provided";
      } else if (error.code === "23505") {
        errorMessage = "Duplicate value";
        details = "This value already exists in the system";
      } else if (error.message?.includes("full_name")) {
        errorMessage = "Name is required";
        details = "Please provide your full name";
      }

      return NextResponse.json(
        {
          error: errorMessage,
          details,
          code: error.code,
        },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      member: publicMember(updatedMember),
    });
  } catch (error: any) {
    console.error("Profile PUT error:", error);
    return NextResponse.json(
      {
        error: "Internal server error",
        details: "Your profile changes could not be saved. Please retry.",
      },
      { status: 500 },
    );
  }
}
