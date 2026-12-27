import { z } from "zod";
import {
  societyError,
  societyType,
  CAC_AUTHORITY,
  cacNumber,
  cacType,
} from "@/lib/cac-registration";
import { NextResponse } from "next/server";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  cooperativeProfileSchema,
  profileAliases,
} from "@/lib/cooperative-profile";
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await platformActor();
    if (!actor)
      return NextResponse.json(
        { error: "Platform administrator required" },
        { status: 403 },
      );
    const { id } = await context.params;
    if (!/^[a-f0-9-]{36}$/i.test(id))
      return NextResponse.json(
        { error: "Invalid cooperative" },
        { status: 400 },
      );
    const body = await request.json();
    const parsed = cooperativeProfileSchema
      .extend({
        business_description:
          cooperativeProfileSchema.shape.business_description
            .or(z.literal(""))
            .optional(),
        social_links: cooperativeProfileSchema.shape.social_links.optional(),
      })
      .safeParse(body.profile);
    if (
      !parsed.success ||
      typeof body.reason !== "string" ||
      body.reason.trim().length < 10 ||
      body.reason.length > 1000
    )
      return NextResponse.json(
        {
          error: parsed.success
            ? "Provide a correction reason of 10–1000 characters"
            : parsed.error.issues
                .map((issue) => `${issue.path.join(" ")}: ${issue.message}`)
                .join(". "),
        },
        { status: 400 },
      );
    const db = createAdminClient();
    const { data: before, error: readError } = await db
      .from("organizations")
      .select(Object.keys(cooperativeProfileSchema.shape).join(","))
      .eq("id", id)
      .maybeSingle();
    if (readError) throw readError;
    if (!before)
      return NextResponse.json(
        { error: "Cooperative not found" },
        { status: 404 },
      );
    const previous = before as unknown as Record<string, unknown>;
    if (
      previous.business_description &&
      parsed.data.business_description === ""
    )
      return NextResponse.json(
        { error: "Enter a business description." },
        { status: 400 },
      );
    if (
      societyType(previous.registration_type) ||
      societyType(parsed.data.registration_type)
    ) {
      const problem = societyError({
        registrationType: parsed.data.registration_type,
        registrationNumber: parsed.data.registration_number,
        issuingAuthority: parsed.data.issuing_authority,
      });
      if (
        problem ||
        previous.registration_type !== parsed.data.registration_type
      )
        return NextResponse.json(
          {
            error:
              problem || "Keep the original cooperative registration type.",
          },
          { status: 400 },
        );
    }
    const type = cacType(previous.registration_type);
    if (
      (type || cacType(parsed.data.registration_type)) &&
      previous.registration_type !== parsed.data.registration_type
    )
      return NextResponse.json(
        {
          error:
            "The registration type must match the submitted CAC documents.",
        },
        { status: 400 },
      );
    if (type) {
      const number = cacNumber(type, parsed.data.registration_number);
      // Preserve unchanged legacy identifiers when correcting other fields.
      if (
        !number &&
        previous.registration_number !== parsed.data.registration_number
      )
        return NextResponse.json(
          {
            error: `Enter a 6 or 7 digit ${type.prefix} number from the certificate.`,
          },
          { status: 400 },
        );
      if (number) parsed.data.registration_number = number;
      parsed.data.issuing_authority = CAC_AUTHORITY;
    }
    const { error } = await db
      .from("organizations")
      .update({
        ...profileAliases(parsed.data),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) throw error;
    const audited = await recordAdminEvent(
      request,
      { ...actor, organizationId: id },
      "cooperative.profile_updated",
      "success",
      {
        organization_id: id,
        reason: body.reason.trim(),
        changed_fields: Object.keys(parsed.data).filter(
          (key) =>
            String(previous[key] ?? "") !==
            String(parsed.data[key as keyof typeof parsed.data]),
        ),
        before,
        after: parsed.data,
      },
    );
    return NextResponse.json({
      success: true,
      warning: audited
        ? undefined
        : "Profile saved, but the activity entry could not be stored.",
    });
  } catch {
    return NextResponse.json(
      { error: "Profile correction could not be saved. Please retry." },
      { status: 503 },
    );
  }
}
