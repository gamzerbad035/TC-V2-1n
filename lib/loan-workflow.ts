import { NextResponse } from "next/server";
import { staffOwner } from "@/lib/staff-owner";
import { getMemberSession } from "@/lib/member-auth";
import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { createAdminClient } from "@/lib/supabase/server";
import { sendActivitySMS } from "@/lib/activity-sms";

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
export async function loanWorkflow(request: Request, kind: "owner" | "member") {
  try {
    const owner = kind === "owner" ? await staffOwner() : null;
    const session = kind === "member" ? await getMemberSession() : null;
    const org = owner?.organizationId || session?.organizationId;
    const actor = owner?.userId || session?.memberId;
    if (
      !org ||
      !actor ||
      session?.requirePasswordChange ||
      (session && !["active", "approved"].includes(session.status))
    )
      return fail("Sign in with an active account.", 403);
    const db = createAdminClient();
    const scope = { p_org: org, p_member: session?.memberId ?? null };
    if (request.method === "GET") {
      const params = new URL(request.url).searchParams;
      const loan = params.get("loan");
      if (loan) {
        if (!uuid.test(loan)) return fail("Invalid loan.");
        const { data, error } = await db.rpc("loan_statement", {
          ...scope,
          p_loan: loan,
        });
        if (error || !data) return fail("Statement unavailable.", 404);
        return NextResponse.json(data);
      }
      const rows: any[] = [];
      let after: string | null = null;
      for (;;) {
        const page = await db.rpc("loan_portfolio", {
          ...scope,
          p_after: after,
        });
        if (page.error || !Array.isArray(page.data))
          return fail(
            "Unable to verify the loan register. Please refresh.",
            503,
          );
        rows.push(...page.data);
        if (page.data.length < 100) break;
        after = rows[rows.length - 1].id;
      }
      const inbox = session
        ? await db.rpc("loan_guarantee_inbox", scope)
        : { data: [], error: null };
      if (inbox.error)
        return fail("Guarantee requests are temporarily unavailable.", 503);
      return NextResponse.json(
        { loans: rows, guarantees: inbox.data },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (
      !request.headers.get("content-type")?.includes("application/json") ||
      request.headers.get("sec-fetch-site") === "cross-site"
    )
      return fail("Request rejected.", 403);
    const { loanId, action, password, revision, note, months, amount } =
      await request.json();
    if (
      typeof loanId !== "string" ||
      !uuid.test(loanId) ||
      typeof action !== "string" ||
      (typeof note === "string" && note.length > 1000)
    )
      return fail("Check the loan reference and action.");
    if (session) {
      const denied = await confirmMemberActionPassword(session, password);
      if (denied) return denied;
    }
    const { data, error } = await db.rpc("loan_case_action", {
      p_org: org,
      p_loan: loanId,
      p_kind: kind,
      p_actor: actor,
      p_action: action,
      p_input: { revision, note, months, amount },
    });
    if (error || !data?.success)
      return fail(
        error?.code === "P0001"
          ? error.message
          : "Could not confirm the change. Refresh the loan before retrying.",
        409,
      );
    if (action === "fund")
      await sendActivitySMS({
        org,
        member: data.member,
        amount: Number(data.principal),
        event: "loan.disbursed",
        reference: "LOAN-" + loanId,
      }).catch(() => console.error("Loan notification unavailable"));
    return NextResponse.json({ success: true });
  } catch {
    return fail(
      "Loan management unavailable. Refresh to verify the latest status.",
      503,
    );
  }
}
