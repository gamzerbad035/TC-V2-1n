import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { staffOwner } from "@/lib/staff-owner";
import { recordAdminEvent } from "@/lib/console/server";
import { allowAuthRequest, tokenHash } from "@/lib/auth-actions";
import { sessionSecret, SESSION_ISSUER } from "@/lib/session-secret";
import { createAdminClient } from "@/lib/supabase/server";
import {
  ImportError,
  parseImport,
  validAsOf,
  type ImportRow,
} from "@/lib/member-import";

const audience = "cooperative-record-preview";
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const unavailable = () =>
  json(
    {
      error: "Unable to load the import. Check import history before retrying.",
    },
    503,
  );
const denied = () =>
  json(
    { error: "A cooperative owner and current subscription are required." },
    403,
  );
const stale = () =>
  json(
    {
      error:
        "Your review expired or the records changed. Preview this file again before importing.",
    },
    409,
  );
async function owner() {
  const actor = await staffOwner();
  const org = actor?.organization;
  return org &&
    ["active", "trial"].includes(org.subscription_status) &&
    Date.parse(org.subscription_end_date) > Date.now()
    ? actor
    : null;
}
export async function GET(request: Request) {
  try {
    const actor = await owner();
    if (!actor) return denied();
    const db = createAdminClient();
    const params = new URL(request.url).searchParams;
    const id = params.get("batch");
    if (id) {
      if (!z.string().uuid().safeParse(id).success)
        return json({ error: "Invalid import reference." }, 400);
      const { data, error } = await db
        .from("cooperative_historical_records")
        .select(
          "line,legacy_id,created_member,savings_ngn,contributions_ngn,outstanding_loan_ngn,members!inner(member_id,full_name,organization_id)",
        )
        .eq("organization_id", actor.organizationId)
        .eq("members.organization_id", actor.organizationId)
        .eq("batch_id", id)
        .order("line")
        .limit(250);
      if (error) return unavailable();
      const rows = (data || []).map((record) => {
        const m = Array.isArray(record.members)
          ? record.members[0]
          : record.members;
        return {
          line: record.line,
          cells: [
            record.legacy_id.startsWith("@") ? "" : record.legacy_id,
            m.member_id,
            m.full_name,
            "",
            "",
            "",
            ...[
              record.savings_ngn,
              record.contributions_ngn,
              record.outstanding_loan_ngn,
            ].map((v) => (v == null ? "" : Number(v).toFixed(2))),
          ],
          memberId: m.member_id,
          action: record.created_member ? "new" : "match",
          error: "",
        };
      });
      return json({ rows });
    }
    const offset = Number(params.get("offset") || 0);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000)
      return json({ error: "Invalid page." }, 400);
    const { data, error } = await db
      .from("cooperative_record_batches")
      .select("id,as_of,created_at,created_count,matched_count,skipped_count")
      .eq("organization_id", actor.organizationId)
      .order("created_at", { ascending: false })
      .range(offset, offset + 10);
    return error
      ? unavailable()
      : json({ batches: data.slice(0, 10), more: data.length > 10 });
  } catch {
    return unavailable();
  }
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (
      !origin ||
      origin !== new URL(request.url).origin ||
      !request.headers.get("content-type")?.startsWith("application/json")
    )
      return denied();
    if (Number(request.headers.get("content-length")) > 1200000)
      return json({ error: "File too large." }, 413);
    const actor = await owner();
    if (!actor) return denied();
    if (!(await allowAuthRequest("record-import:" + actor.userId, 30)))
      return json({ error: "Please wait before trying another file." }, 429);
    const body = await request.json().catch(() => null);
    if (
      !body ||
      !["preview", "confirm"].includes(body.action) ||
      typeof body.csv !== "string" ||
      !validAsOf(body.asOf)
    )
      return json(
        { error: "Select a CSV and a valid record date no later than today." },
        400,
      );
    const rows = parseImport(body.csv);
    if(rows.some(row=>!row.error&&!row.cells[1]?.trim()))return json({error:"Historical records need an existing member ID. Use Invite members for new applications."},400);
    const source = tokenHash(
      JSON.stringify([actor.organizationId, body.asOf, body.csv]),
    );
    let confirmed: number[] | null = null;
    if (body.action === "confirm") {
      try {
        const { payload } = await jwtVerify(
          body.review,
          sessionSecret("staff"),
          {
            algorithms: ["HS256"],
            audience,
            issuer: SESSION_ISSUER,
            subject: actor.userId,
          },
        );
        if (
          payload.source !== source ||
          !Array.isArray(payload.lines) ||
          !payload.lines.length
        )
          return stale();
        confirmed = payload.lines;
      } catch {
        return stale();
      }
    }
    const valid = rows.filter((r) => !r.error);
    if (!valid.length) return json({ rows });
    const { data, error } = await createAdminClient().rpc(
      "cooperative_import_records",
      {
        p_org: actor.organizationId,
        p_actor: actor.userId,
        p_as_of: body.asOf,
        p_total: rows.length,
        p_rows: valid.map(({ line, cells }) => ({ line, cells })),
        p_confirm: confirmed,
      },
    );
    if (error) {
      if (error.message === "import_denied") return denied();
      if (error.message === "stale_import" || error.code === "23505")
        return stale();
      return unavailable();
    }
    if (
      !data ||
      data.rows?.length !== valid.length ||
      !!data.batch !== !!confirmed
    )
      return unavailable();
    const checks = new Map<number, Partial<ImportRow>>(
      data.rows.map((r: ImportRow) => [r.line, r]),
    );
    for (const row of valid) {
      const result = checks.get(row.line);
      if (!result || (!result.error && !result.action)) return unavailable();
      Object.assign(row, result);
    }
    const lines = valid.filter((r) => !r.error).map((r) => r.line);
    if (confirmed) {
      await recordAdminEvent(
        request,
        actor,
        "members.history_imported",
        "success",
        {
          batch_id: data.batch,
          imported: lines.length,
          skipped: rows.length - lines.length,
        },
      );
      return json({ rows, batch: data.batch });
    }
    const review = lines.length
      ? await new SignJWT({ source, lines })
          .setProtectedHeader({ alg: "HS256" })
          .setIssuer(SESSION_ISSUER)
          .setAudience(audience)
          .setSubject(actor.userId)
          .setIssuedAt()
          .setExpirationTime("15m")
          .sign(sessionSecret("staff"))
      : null;
    return json({ rows, review });
  } catch (e) {
    return e instanceof ImportError
      ? json({ error: e.message }, 400)
      : unavailable();
  }
}
