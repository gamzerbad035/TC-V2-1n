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
    const parsed = cooperativeProfileSchema.safeParse(body.profile);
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
            String(
              (before as unknown as Record<string, unknown>)[key] ?? "",
            ) !== String(parsed.data[key as keyof typeof parsed.data]),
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
